// Lyric word segmentation (patches Intl.Segmenter; see the module).
import "@/utils/lyrics/segmenter";
import { createApp, watch } from "vue";
import { createPinia } from "pinia";
import { useI18n } from "@/locale";
import { useSafeAreaVars } from "./composables/useSafeAreaVars";
import piniaPluginPersistedstate from "pinia-plugin-persistedstate";

import App from "@/App.vue";
import router from "@/router/index";
import { audioPreheat } from "@/utils/tauri/audio/bridge";
import { isTauri } from "@/utils/tauri/core/runtime";
import { windowManager } from "@/utils/tauri/window/manager";
import { persistPlaybackNow } from "@/utils/AudioContext";
import { installTauriPinia, startTauriPiniaStores } from "@/utils/tauri/store/piniaPersistence";
import useSettingDataStore, { repairSettingData } from "@/store/settingData";
import useSiteDataStore, { repairSiteData } from "@/store/siteData";
import useUserDataStore from "@/store/userData";
import { loadMusicPersist } from "@/store/musicPersistedData";
import { installExternalLinkInterceptor } from "@/utils/app/openLink";
import { IS_LOCAL_BUILD } from "@/utils/app/buildEnvironment";
import { initPageScroll } from "@/utils/ui/pageScroll";
import { setNcmTransport, setNcmCookieSource } from "@/utils/ncm/request";

// 全局样式
import "@/style/global.scss";
import "@/style/animate.scss";
import "@/style/apple-music.scss";

// Mobile browsers only retract their toolbars while the document scrolls, so
// the app shell unlocks its fixed viewport there (see utils/ui/pageScroll).
initPageScroll();

// ── Web deployment freshness ────────────────────────────────────────────────
// Every build emits a unique `version.json`. Open pages poll it (3s) and, the
// moment it differs from the build they booted with, unregister the service
// worker, clear all Cache Storage entries and reload the page. That applies to
// production and local builds alike and leaves no previous precache behind.
// Only local builds show a "refreshing" notice; production refreshes silently.
if (import.meta.env.PROD && !isTauri()) {
  let refreshing = false;

  const reloadFresh = () => {
    if (refreshing) return;
    refreshing = true;
    if (IS_LOCAL_BUILD) {
      window.$message?.info("站点已更新，正在刷新缓存", { duration: 1200 });
    }
    window.setTimeout(
      async () => {
        try {
          if ("serviceWorker" in navigator) {
            const registrations = await navigator.serviceWorker.getRegistrations();
            await Promise.all(
              registrations.map((registration) => registration.unregister().catch(() => false)),
            );
          }
        } catch {
          // Best effort: the reload below still fetches a fresh document.
        }
        try {
          if ("caches" in window) {
            const keys = await caches.keys();
            await Promise.all(keys.map((key) => caches.delete(key)));
          }
        } catch {
          // Cache Storage can be unavailable in private contexts.
        }
        window.location.reload();
      },
      IS_LOCAL_BUILD ? 900 : 0,
    );
  };

  const checkBuildVersion = async () => {
    if (refreshing) return;
    try {
      const response = await fetch(`/version.json?t=${Date.now()}`, { cache: "no-store" });
      if (!response.ok) return;
      const data = (await response.json()) as { version?: string };
      if (data?.version && data.version !== __APP_VERSION__) reloadFresh();
    } catch {
      // Offline or a transient network error: try again on the next tick.
    }
  };

  void checkBuildVersion();
  window.setInterval(checkBuildVersion, 3000);
  window.addEventListener("online", checkBuildVersion);
  window.addEventListener("focus", checkBuildVersion);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void checkBuildVersion();
  });

  if ("serviceWorker" in navigator) {
    const hadController = Boolean(navigator.serviceWorker.controller);
    let updateCheckStarted = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      // A first install also claims the page; only an already-controlled page
      // that has performed an update check reloads from here.
      if (!hadController || !updateCheckStarted) return;
      reloadFresh();
    });

    window.addEventListener("load", () => {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .then((registration) => {
          const check = () => {
            updateCheckStarted = true;
            void registration.update().catch(() => {});
          };
          check();
          window.setInterval(check, 5000);
        })
        .catch((error) => console.warn("[pwa] service worker registration failed", error));
    });
  }
}

/**
 * 启动流程之所以是异步的：Tauri 的 store 后端要经过一次 IPC 才能拿到状态，
 * 而 useI18n() 会同步读 settingData.language、主题也在挂载时就要读到位。
 * 先把托管的 store hydrate 完再挂载，挂载后就不会有状态跳变。
 * Web 环境下 installTauriPinia 直接返回 false，await 只多花一个微任务。
 */
async function bootstrap() {
  const pinia = createPinia();
  pinia.use(piniaPluginPersistedstate);
  // 播放队列存在 IndexedDB（只有异步接口），必须在任何 store 实例化之前预载——
  // `.use(router)` 就会触发首次导航和守卫。见 store/musicPersistedData。
  await Promise.all([installTauriPinia(pinia), loadMusicPersist()]);

  // 顺序是硬约束：pinia.use() 在 `app.use(pinia)` 之前只是把插件挂进
  // toBeInstalled 队列（pinia 源码里 `use()` 判的是 `this._a`），要等安装到
  // app 上才真正生效。在这之前实例化 store，persistedstate 不会 hydrate、
  // $tauri 也不会注入——store 会静悄悄停在默认值上。
  const app = createApp(App).use(pinia).use(router);

  // 持久化层出任何问题都不能让页面白屏。走到这里 persistedstate 已经
  // hydrate 完了（localStorage 那份是同步的），Tauri 层失败只是少了落盘和
  // 跨窗口同步——Web 上更是整段都不该存在。
  try {
    const settingData = useSettingDataStore(pinia);
    const siteData = useSiteDataStore(pinia);
    await startTauriPiniaStores([
      // onHydrated 是版本修复步：Tauri store 文件可能是旧版本写的，而它的
      // $patch 发生在 persistedstate 的 afterHydrate 之后。回调幂等。
      { store: settingData, onHydrated: () => repairSettingData(settingData) },
      { store: siteData, onHydrated: () => repairSiteData(siteData) },
      useUserDataStore(pinia),
    ]);
  } catch (err) {
    console.error("[main] persistence bootstrap failed", err);
  }

  // NCM 接口链路：必须在 hydrate 之后才知道用户选的是哪条，之后跟随设置变化。
  // Web 环境下 setNcmTransport 自己会退回 remote，不需要在这里分支。
  {
    const settingData = useSettingDataStore(pinia);
    // 内嵌链路必须显式带 cookie（远端链路靠 withCredentials）。store 才是权威副本：
    // 桌面端 userData 落在 Tauri store 文件里，hydrate 只会填回 store，不会重写
    // localStorage 里那个独立的 "cookie" 键——照着 localStorage 读会在已登录的情况下
    // 读到空，而缺 cookie 的 /song/url/v1 不报错，只是安静地返回 30 秒试听片段。
    setNcmCookieSource(() => useUserDataStore(pinia).cookie ?? "");
    setNcmTransport(settingData.ncmTransport);
    // 下载队列活在 Rust 里，所以它拿不到 store——凭据必须推给它。用 watch 而不是
    // 只在启动时推一次：队列会比开启它的那个页面活得更久（Android 上 WebView 被系统
    // 回收是常态），而它没法在需要的时候回头问页面要 cookie。
    if (isTauri()) {
      const userData = useUserDataStore(pinia);
      watch(
        () => userData.cookie,
        (cookie) => {
          void import("@/utils/library/download").then((m) =>
            m.downloadSetCredentials(cookie || null).catch((err) => {
              console.warn("[main] could not push download credentials", err);
            }),
          );
        },
        { immediate: true },
      );
      // 音频缓存上限同样活在 Rust 里：启动时推一次，之后跟随设置变化。
      watch(
        () => settingData.audioCacheBudget,
        (bytes) => {
          void import("@/utils/tauri/storage").then((m) =>
            m.storageSetAudioBudget(bytes).catch((err) => {
              console.warn("[main] could not push the audio cache budget", err);
            }),
          );
        },
        { immediate: true },
      );
    }
    watch(
      () => settingData.ncmTransport,
      (mode) => {
        setNcmTransport(mode);
        // 原生播放源解析跟随同一条链路。配置是推送式的（planner 在 WebView 冻结
        // 时仍在解析），所以切换后必须主动重推，不能等下一次自然触发。
        void import("@/utils/AudioContext/native/NativeResolverConfigSync").then((m) =>
          m.syncNativeResolverConfig({ force: true }),
        );
      },
    );
  }

  // 国际化（读 settingData.language，必须在 hydrate 之后）
  useI18n(app);

  useSafeAreaVars();

  // 外链统一出口：Tauri 交给系统浏览器，Web 走新标签页
  installExternalLinkInterceptor();

  app.mount("#app");

  // SF Pro is a separate async chunk: first paint uses the system fallback and
  // the webfonts arrive once the main thread is idle (CJK still uses PingFang).
  const loadAppleFonts = () => void import("@/style/loadAppleFonts");
  if (typeof window.requestIdleCallback === "function") {
    window.requestIdleCallback(loadAppleFonts, { timeout: 1200 });
  } else {
    window.setTimeout(loadAppleFonts, 200);
  }

  if (isTauri()) {
    // AppHandle::exit gives the page no pagehide; Rust asks for this instead.
    void windowManager.onExitFlushRequested(persistPlaybackNow);
    void audioPreheat().catch((err) => {
      console.warn("[main] native audio preheat failed", err);
    });
  }
}

bootstrap().catch((err) => {
  console.error("[main] bootstrap failed", err);
});
