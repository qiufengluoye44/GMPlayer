<template>
  <!-- 全局配置组件 -->
  <n-config-provider
    :locale="zhCN"
    :date-locale="dateZhCN"
    :theme="theme"
    :theme-overrides="themeOverrides"
    :breakpoints="{
      xs: 0,
      mb: 480,
      s: 640,
      m: 1024,
      l: 1280,
      xl: 1536,
      xxl: 1920,
    }"
    abstract
    inline-theme-disabled
  >
    <n-global-style />
    <n-loading-bar-provider>
      <n-dialog-provider>
        <n-notification-provider :placement="isMobile ? 'top' : 'top-right'">
          <n-message-provider :max="3" :duration="2000" :placement="isMobile ? 'top' : 'top'">
            <slot></slot>
            <NaiveProviderContent />
          </n-message-provider>
        </n-notification-provider>
      </n-dialog-provider>
    </n-loading-bar-provider>
  </n-config-provider>
</template>

<script setup>
import {
  zhCN,
  dateZhCN,
  darkTheme,
  useOsTheme,
  useLoadingBar,
  useDialog,
  useMessage,
  useNotification,
} from "naive-ui";
import { nextTick } from "vue";
import { settingStore } from "@/store";
import { useDspSettings } from "@/composables/useDspSettings";
import { useAudioOutputSetting } from "@/composables/useAudioOutputSetting";
import { useResponsiveLayout } from "@/composables/useResponsiveLayout";
import { isMobileDevice, isTauri, windowManager } from "@/utils/tauri";
import themeColorData from "./themeColor.json";
import { createInterfaceTheme } from "./interfaceTheme";
import { isTouchOnly } from "@/utils/ui/touchOnly";

const setting = settingStore();
useDspSettings();
useAudioOutputSetting();

const { isMobile } = useResponsiveLayout();
const contrastQuery = window.matchMedia("(prefers-contrast: more)");
const increasedContrast = ref(contrastQuery.matches);
const updateContrast = (event) => (increasedContrast.value = event.matches);
const accentColors = ref(themeColorData.red);
const interfaceTheme = computed(() =>
  createInterfaceTheme(accentColors.value, {
    dark: setting.getSiteTheme === "dark",
    mobile: isMobile.value,
    touch: isTouchOnly(),
    increasedContrast: increasedContrast.value,
  }),
);
const osThemeRef = useOsTheme();
const themeOverrides = computed(() => interfaceTheme.value.overrides);

// 明暗切换
const theme = ref(null);
const themeColorMeta = document.querySelector('meta[name="theme-color"]');
let themeReady = false;
let skipNextThemeWatch = false;
let initializingTheme = true;
const usesDesktopTauriShell = isTauri() && !isMobileDevice();
let nativeThemeSyncToken = 0;

const syncNativeWindowTheme = async () => {
  if (!usesDesktopTauriShell) return;

  const token = ++nativeThemeSyncToken;
  const dark = setting.getSiteTheme === "dark";
  await nextTick();
  if (token !== nativeThemeSyncToken) return;
  try {
    await windowManager.setMainWindowEffectTheme(dark);
  } catch (error) {
    console.error("[WindowEffect] Failed to apply the native main-window theme", error);
  }
};

const prefersReducedMotion = () =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

const runThemeTransition = (apply, targetTheme = setting.getSiteTheme) => {
  window.dispatchEvent(new Event("gmplayer-cancel-layer-motion"));
  if (!themeReady || prefersReducedMotion()) {
    apply();
    themeReady = true;
    void syncNativeWindowTheme();
    return;
  }

  const root = document.documentElement;

  if (document.startViewTransition) {
    const hasCustomOrigin = root.dataset.themeTransitionOrigin === "custom";
    const x = hasCustomOrigin
      ? Number.parseFloat(root.style.getPropertyValue("--theme-transition-x"))
      : window.innerWidth / 2;
    const y = hasCustomOrigin
      ? Number.parseFloat(root.style.getPropertyValue("--theme-transition-y"))
      : window.innerHeight / 2;
    const safeX = Number.isFinite(x) ? x : window.innerWidth / 2;
    const safeY = Number.isFinite(y) ? y : window.innerHeight / 2;
    const radius = Math.hypot(
      Math.max(safeX, window.innerWidth - safeX),
      Math.max(safeY, window.innerHeight - safeY),
    );
    const currentShellColor = getComputedStyle(root).getPropertyValue("--app-shell-bg").trim();
    const nextShellColor = targetTheme === "dark" ? "#1c1c1e" : "#ffffff";

    root.style.setProperty("--theme-transition-x", `${safeX}px`);
    root.style.setProperty("--theme-transition-y", `${safeY}px`);
    root.style.setProperty("--theme-transition-radius", `${radius}px`);
    root.style.setProperty(
      "--theme-transition-old-bg",
      currentShellColor || (targetTheme === "dark" ? "#ffffff" : "#1c1c1e"),
    );
    root.style.setProperty("--theme-transition-new-bg", nextShellColor);
    delete root.dataset.themeTransitionOrigin;
    root.classList.add("theme-view-transition");
    root.classList.add(
      targetTheme === "dark" ? "theme-transition-to-dark" : "theme-transition-to-light",
    );

    const transition = document.startViewTransition(async () => {
      apply();
      await nextTick();
    });
    // The native material is not part of the WebView snapshot. Update it in
    // parallel once the main-frame snapshots are ready so Rust never blocks
    // the transition callback and the sidebar never participates in the mask.
    void transition.ready.then(syncNativeWindowTheme, syncNativeWindowTheme);
    transition.finished.finally(() => {
      root.classList.remove(
        "theme-view-transition",
        "theme-transition-to-dark",
        "theme-transition-to-light",
      );
      root.style.removeProperty("--theme-transition-old-bg");
      root.style.removeProperty("--theme-transition-new-bg");
    });
    return;
  }

  root.classList.add("theme-transitioning");
  requestAnimationFrame(() => {
    apply();
    void syncNativeWindowTheme();
    window.setTimeout(() => {
      root.classList.remove("theme-transitioning");
    }, 260);
  });
};

const applyTheme = () => {
  document.documentElement.dataset.theme = setting.getSiteTheme;
  document.documentElement.style.colorScheme = setting.getSiteTheme;

  if (setting.getSiteTheme === "light") {
    theme.value = null;
    themeColorMeta?.setAttribute("content", "#ffffff");
    setCssVariable("--message-bg", "rgba(255, 255, 255, 0.86)");
    setCssVariable("--message-border", "rgba(0, 0, 0, 0.08)");
    setCssVariable("--acrylic-bg", "rgba(255, 255, 255, 0.72)");
    setCssVariable("--acrylic-border", "rgba(0, 0, 0, 0.08)");
    setCssVariable("--app-shell-bg", "#ffffff");
    setCssVariable("--app-shell-rgb", "255, 255, 255");
    setCssVariable("--layout-bg", "#ffffff");
    setCssVariable("--content-panel-bg", "#ffffff");
    setCssVariable("--content-panel-border-base", "rgba(0, 0, 0, 0.08)");
    setCssVariable("--content-panel-edge-shadow", "transparent");
    setCssVariable("--content-panel-gradient-overlay", "rgba(255, 255, 255, 0.94)");
    setCssVariable("--content-panel-hero-wash-opacity", "0.06");
    setCssVariable("--content-panel-mid-wash-opacity", "0.03");
    setCssVariable("--content-panel-side-wash-opacity", "0.02");
    setCssVariable("--content-panel-wash-opacity", "0.02");
    setCssVariable("--content-panel-shadow", "none");
  } else if (setting.getSiteTheme === "dark") {
    theme.value = darkTheme;
    themeColorMeta?.setAttribute("content", "#1c1c1e");
    setCssVariable("--message-bg", "rgba(44, 44, 46, 0.88)");
    setCssVariable("--message-border", "rgba(255, 255, 255, 0.1)");
    setCssVariable("--acrylic-bg", "rgba(28, 28, 30, 0.72)");
    setCssVariable("--acrylic-border", "rgba(255, 255, 255, 0.08)");
    setCssVariable("--app-shell-bg", "#1c1c1e");
    setCssVariable("--app-shell-rgb", "28, 28, 30");
    setCssVariable("--layout-bg", "#1c1c1e");
    setCssVariable("--content-panel-bg", "#1c1c1e");
    setCssVariable("--content-panel-border-base", "rgba(255, 255, 255, 0.08)");
    setCssVariable("--content-panel-edge-shadow", "transparent");
    setCssVariable("--content-panel-gradient-overlay", "rgba(28, 28, 30, 0.78)");
    setCssVariable("--content-panel-hero-wash-opacity", "0.18");
    setCssVariable("--content-panel-mid-wash-opacity", "0.08");
    setCssVariable("--content-panel-side-wash-opacity", "0.08");
    setCssVariable("--content-panel-wash-opacity", "0.1");
    setCssVariable("--content-panel-shadow", "none");
  }
};

const changeTheme = () => {
  runThemeTransition(applyTheme);
};

const setSiteThemeWithTransition = (nextTheme) => {
  if (nextTheme === setting.getSiteTheme) return;
  skipNextThemeWatch = true;
  runThemeTransition(() => {
    setting.setSiteTheme(nextTheme);
    applyTheme();
  }, nextTheme);
};

window.$setSiteThemeWithTransition = setSiteThemeWithTransition;

// 根据系统决定明暗切换
const osThemeChange = (val) => {
  if (setting.themeMode === "system" || setting.themeAuto) {
    setting.themeMode = "system";
    setting.themeAuto = true;
    setting.theme = val === "dark" ? "dark" : "light";
  }
};

const applyThemeMode = (mode) => {
  if (mode === "system") {
    setting.themeAuto = true;
    setting.theme = osThemeRef.value === "dark" ? "dark" : "light";
  } else {
    setting.themeAuto = false;
    setting.theme = mode === "dark" ? "dark" : "light";
  }
};

// 配置主题色：外观锁定为 Apple Music 蓝，其它颜色和自定义主题不再生效。
const LOCKED_THEME_TYPE = "blue";
const changeThemeColor = () => {
  const color = themeColorData[LOCKED_THEME_TYPE];
  if (setting.themeType !== LOCKED_THEME_TYPE) setting.themeType = LOCKED_THEME_TYPE;
  if (setting.themeData?.label !== LOCKED_THEME_TYPE) {
    setting.themeData = { ...color };
  }
  accentColors.value = color;
};

// 修改全局颜色
const setCssVariable = (name, value) => {
  document.documentElement.style.setProperty(name, value);
  // document.body.style.setProperty(name, value);
};

watch(
  interfaceTheme,
  ({ variables }) => {
    for (const [name, value] of Object.entries(variables)) setCssVariable(name, value);
  },
  { immediate: true },
);

// 挂载 naive 组件的方法
const setupNaiveTools = () => {
  window.$loadingBar = useLoadingBar(); // 进度条
  window.$notification = useNotification(); // 通知
  window.$message = useMessage(); // 信息
  window.$dialog = useDialog(); // 对话框
};

const NaiveProviderContent = defineComponent({
  setup() {
    setupNaiveTools();
  },
  render() {},
});

// 监听明暗变化
watch(
  () => setting.getSiteTheme,
  () => {
    if (initializingTheme) {
      skipNextThemeWatch = false;
      return;
    }
    if (skipNextThemeWatch) {
      skipNextThemeWatch = false;
      return;
    }
    changeTheme();
  },
);

// 监听系统明暗变化
watch(
  () => osThemeRef.value,
  (val) => {
    osThemeChange(val);
  },
);

watch(
  () => setting.themeMode,
  (val) => {
    applyThemeMode(val);
  },
);

watch(
  () => setting.themeAuto,
  (val) => {
    if (val) {
      setting.themeMode = "system";
      osThemeChange(osThemeRef.value);
    } else if (setting.themeMode === "system") {
      setting.themeMode = setting.theme;
    }
  },
);

// 监听主题色变化
watch(
  () => setting.themeType,
  (val) => changeThemeColor(val),
);
watch(
  () => setting.themeData,
  (val) => changeThemeColor(val.label),
);

onMounted(async () => {
  contrastQuery.addEventListener("change", updateContrast);
  try {
    applyThemeMode(setting.themeMode ?? (setting.themeAuto ? "system" : setting.theme));
    applyTheme();
    await syncNativeWindowTheme();
    themeReady = true;
    changeThemeColor(setting.themeType);
  } finally {
    await nextTick();
    initializingTheme = false;
  }
});

onBeforeUnmount(() => {
  contrastQuery.removeEventListener("change", updateContrast);
  if (window.$setSiteThemeWithTransition === setSiteThemeWithTransition) {
    delete window.$setSiteThemeWithTransition;
  }
});
</script>

<style lang="scss">
@media (prefers-reduced-motion: no-preference) {
  html.theme-view-transition *,
  html.theme-view-transition *::before,
  html.theme-view-transition *::after {
    transition: none !important;
    animation: none !important;
  }

  html.theme-transitioning,
  html.theme-transitioning body,
  html.theme-transitioning #app,
  html.theme-transitioning .n-card,
  html.theme-transitioning .n-layout,
  html.theme-transitioning .n-layout-sider,
  html.theme-transitioning .n-layout-header,
  html.theme-transitioning .n-button,
  html.theme-transitioning .n-input,
  html.theme-transitioning .n-select,
  html.theme-transitioning .n-modal,
  html.theme-transitioning .n-drawer,
  html.theme-transitioning .n-popover {
    transition:
      background-color 240ms cubic-bezier(0.22, 1, 0.36, 1),
      border-color 240ms cubic-bezier(0.22, 1, 0.36, 1),
      box-shadow 240ms cubic-bezier(0.22, 1, 0.36, 1),
      color 180ms cubic-bezier(0.22, 1, 0.36, 1) !important;
  }

  html.theme-view-transition::view-transition-old(root),
  html.theme-view-transition::view-transition-new(root) {
    animation: none;
    mix-blend-mode: normal;
  }

  html.theme-view-transition::view-transition-old(root) {
    background-color: var(--theme-transition-old-bg);
  }

  html.theme-view-transition::view-transition-new(root) {
    background-color: var(--theme-transition-new-bg);
  }

  html.theme-transition-to-dark::view-transition-old(root) {
    z-index: 1;
  }

  html.theme-transition-to-dark::view-transition-new(root) {
    z-index: 2;
    animation: theme-circle-reveal 480ms cubic-bezier(0.22, 1, 0.36, 1) both;
  }

  html.theme-transition-to-light::view-transition-old(root) {
    z-index: 2;
    animation: theme-circle-conceal 460ms cubic-bezier(0.4, 0, 0.2, 1) both;
  }

  html.theme-transition-to-light::view-transition-new(root) {
    z-index: 1;
  }
}

@keyframes theme-circle-conceal {
  from {
    clip-path: circle(
      var(--theme-transition-radius) at var(--theme-transition-x) var(--theme-transition-y)
    );
  }

  to {
    clip-path: circle(0 at var(--theme-transition-x) var(--theme-transition-y));
  }
}

@keyframes theme-circle-reveal {
  from {
    clip-path: circle(0 at var(--theme-transition-x) var(--theme-transition-y));
  }

  to {
    clip-path: circle(
      var(--theme-transition-radius) at var(--theme-transition-x) var(--theme-transition-y)
    );
  }
}
</style>
