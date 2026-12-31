<template>
  <div ref="searchAnchorRef" class="search-anchor">
    <div
      v-if="isMobile"
      class="searchInp search-trigger"
      role="button"
      tabindex="0"
      :aria-label="$t('navigation.search')"
      @pointerdown="getSearchHotData"
      @click="openSearchPanel"
      @keydown.enter="openSearchPanel"
      @keydown.space.prevent="openSearchPanel"
    >
      <n-input
        class="input"
        round
        readonly
        :input-props="{ tabindex: -1 }"
        :placeholder="$t('nav.search.placeholder')"
        aria-hidden="true"
      >
        <template #prefix><n-icon size="16" :component="Search" /></template>
      </n-input>
    </div>
    <Teleport to="body" :disabled="!isMobile">
      <div
        ref="searchRootRef"
        v-show="!isMobile || rendered"
        :class="['searchInp', { active, 'mobile-search-layer': isMobile }]"
        :data-navigation-layer="active ? 'search' : undefined"
        :role="active ? 'dialog' : undefined"
        :aria-modal="active || undefined"
        :aria-label="$t('navigation.search')"
        :inert="isMobile && !active"
      >
        <div class="search-toolbar">
          <n-input
            :class="expanded ? 'input focus' : 'input'"
            :input-props="{
              autocomplete: 'off',
              enterkeyhint: 'search',
              'aria-label': $t('navigation.search'),
            }"
            :placeholder="$t('nav.search.placeholder')"
            ref="searchInpRef"
            round
            clearable
            v-model:value="inputValue"
            @focus="openSearchPanel"
            @keydown="inputkeydown($event)"
            @pointerdown.stop="openSearchPanel"
            @touchstart.stop="openSearchPanel"
            @click.stop="openSearchPanel"
          >
            <template #prefix>
              <n-icon
                size="16"
                :class="expanded ? 'active' : ''"
                :component="Search"
                @pointerdown.stop
                @touchstart.stop
                @click.stop="toggleSearchPanel"
              />
            </template>
          </n-input>
          <div
            :class="['search-cancel-slot', { show: expanded }]"
            :inert="!active"
            :aria-hidden="!active"
          >
            <div class="search-cancel-clip">
              <button type="button" class="search-cancel" @click="closeSearchPanelState">
                {{ $t("navigation.cancel") }}
              </button>
            </div>
          </div>
        </div>
        <Transition name="search-dropdown" :css="!isMobile">
          <n-card
            class="list"
            v-show="expanded && !inputValue"
            :inert="!active"
            content-style="padding: 0"
            @pointerdown.stop
            @touchstart.stop
            @click.stop
          >
            <n-scrollbar>
              <div class="suggest-tip" v-if="!music.getSearchHistory[0] && !searchData.hot[0]">
                <n-icon size="16" :component="Find" />
                <span>{{ $t("nav.search.searchTip") }}</span>
              </div>
              <div class="history-list" v-if="music.getSearchHistory[0] && setting.searchHistory">
                <div class="list-title">
                  <span>{{ $t("nav.search.history") }}</span>
                  <n-popover
                    v-model:show="historyConfirmVisible"
                    trigger="click"
                    placement="bottom-end"
                    :show-arrow="false"
                    :style="{
                      padding: '0',
                      backgroundColor: 'transparent',
                      boxShadow: 'none',
                      border: 'none',
                    }"
                  >
                    <template #trigger>
                      <button type="button" class="del" :aria-label="$t('nav.search.delHistory')">
                        <n-icon size="14">
                          <DeleteFour theme="filled" />
                        </n-icon>
                        <span>{{ $t("nav.search.delHistory") }}</span>
                      </button>
                    </template>
                    <div class="history-confirm" role="alertdialog">
                      <span class="history-confirm__text">{{ $t("nav.search.clearConfirm") }}</span>
                      <div class="history-confirm__actions">
                        <button
                          type="button"
                          class="history-confirm__cancel"
                          @click="historyConfirmVisible = false"
                        >
                          {{ $t("general.dialog.cancel") }}
                        </button>
                        <button type="button" class="history-confirm__danger" @click="clearHistory">
                          {{ $t("nav.search.clear") }}
                        </button>
                      </div>
                    </div>
                  </n-popover>
                </div>
                <div class="history-chips">
                  <button
                    v-for="item in music.getSearchHistory"
                    :key="item"
                    type="button"
                    class="history-chip"
                    v-html="item"
                    @click="toSearch(item, 0)"
                  />
                </div>
              </div>
              <div class="hot-list" v-if="searchData.hot[0]">
                <div class="list-title">
                  <span>{{ $t("nav.search.hotList") }}</span>
                </div>
                <div
                  class="hot-item"
                  v-for="(item, index) in searchData.hot"
                  :key="item"
                  @click="toSearch(item.searchWord, 0)"
                >
                  <div :class="index < 3 ? 'num hot' : 'num'">{{ index + 1 }}</div>
                  <div class="title">
                    <span class="name">
                      <span class="label">{{ item.searchWord }}</span>
                      <span v-if="item.iconUrl" class="tag">
                        {{ item.iconType == 1 ? "HOT" : "UP" }}
                      </span>
                    </span>
                    <n-text class="tip" depth="3" v-html="item.content" />
                  </div>
                </div>
              </div>
            </n-scrollbar>
          </n-card>
        </Transition>
        <Transition name="search-dropdown" :css="!isMobile">
          <n-card
            class="list"
            v-show="expanded && inputValue && searchData.suggest"
            :inert="!active"
            content-style="padding: 0"
            @pointerdown.stop
            @touchstart.stop
            @click.stop
          >
            <n-scrollbar>
              <div class="suggest-tip" v-if="Object.keys(searchData.suggest).length === 0">
                <n-icon size="16" :component="Find" />
                <span>{{ $t("nav.search.noSuggestions") }}</span>
              </div>
              <div class="suggest-all" v-else>
                <div class="loading" v-show="!searchData.suggest.order">
                  <n-icon size="16" :component="Find" />
                  <span>{{ $t("nav.search.searchTip") }}</span>
                </div>
                <div class="suggest-item" v-if="searchData.suggest.songs">
                  <div class="type">
                    <n-icon size="18">
                      <MusicOne theme="filled" />
                    </n-icon>
                    <span class="name">{{ $t("nav.search.songs") }}</span>
                  </div>
                  <span
                    class="names"
                    v-for="songs in searchData.suggest.songs"
                    :key="songs"
                    role="link"
                    tabindex="0"
                    @keydown.enter="toSearch(songs.id, 1, $event)"
                    @click="toSearch(songs.id, 1, $event)"
                  >
                    {{ songs.name }} - {{ songs.artists[0].name }}</span
                  >
                </div>
                <div class="suggest-item" v-if="searchData.suggest.artists">
                  <div class="type">
                    <n-icon size="18">
                      <Voice theme="filled" />
                    </n-icon>
                    <span class="name">{{ $t("nav.search.artists") }}</span>
                  </div>
                  <span
                    class="names"
                    v-for="artists in searchData.suggest.artists"
                    :key="artists"
                    role="link"
                    tabindex="0"
                    @keydown.enter="toSearch(artists.id, 100, $event)"
                    @click="toSearch(artists.id, 100, $event)"
                    v-html="artists.name"
                  />
                </div>
                <div class="suggest-item" v-if="searchData.suggest.albums">
                  <div class="type">
                    <n-icon size="18">
                      <RecordDisc theme="filled" />
                    </n-icon>
                    <span class="name">{{ $t("nav.search.albums") }}</span>
                  </div>
                  <span
                    class="names"
                    v-for="albums in searchData.suggest.albums"
                    :key="albums"
                    role="link"
                    tabindex="0"
                    @keydown.enter="toSearch(albums.id, 10, $event)"
                    @click="toSearch(albums.id, 10, $event)"
                  >
                    {{ albums.name }} - {{ albums.artist.name }}
                  </span>
                </div>
                <div class="suggest-item" v-if="searchData.suggest.playlists">
                  <div class="type">
                    <n-icon size="18">
                      <Record theme="filled" />
                    </n-icon>
                    <span class="name">{{ $t("nav.search.playlists") }}</span>
                  </div>
                  <span
                    class="names"
                    v-for="playlists in searchData.suggest.playlists"
                    :key="playlists"
                    role="link"
                    tabindex="0"
                    @keydown.enter="toSearch(playlists.id, 1000, $event)"
                    @click="toSearch(playlists.id, 1000, $event)"
                  >
                    {{ playlists.name }}
                  </span>
                </div>
              </div>
            </n-scrollbar>
          </n-card>
        </Transition>
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import { animateMini } from "motion-v";
import { getSearchHot, getSearchSuggest } from "@/api/search";
import { Search, MusicOne, Voice, RecordDisc, Record, Find, DeleteFour } from "@icon-park/vue-next";
import { useI18n } from "vue-i18n";
import { musicStore, settingStore } from "@/store";
import { useLayerNavigation } from "@/utils/navigation";
import { useResponsiveLayout } from "@/composables/useResponsiveLayout";
import { layerMotion, motionDuration } from "@/utils/navigation/motion";
import { isRestoringSourceFocus } from "@/utils/navigation/sources";
import { useMotionInterruption } from "@/composables/useMotionInterruption";

const props = defineProps({ location: { type: String, default: "sidebar" } });
const { t } = useI18n();
const navigation = useLayerNavigation();
const music = musicStore();
const setting = settingStore();
const { isMobile } = useResponsiveLayout();
const ownsSearch = computed(() => props.location === (isMobile.value ? "nav" : "sidebar"));
const active = computed(() => ownsSearch.value && navigation.searchVisible.value);
const presented = computed(
  () =>
    ownsSearch.value && navigation.presentedOverlays.value.some((layer) => layer.kind === "search"),
);
const draft = ref("");
const inputValue = computed({
  get: () => navigation.searchLayer.value?.search?.query ?? draft.value,
  set: (value) => {
    draft.value = value ?? "";
    navigation.updateSearchQuery(draft.value);
  },
});
const searchInpRef = ref(null);
const searchRootRef = ref(null);
const searchAnchorRef = ref(null);
const rendered = ref(false);
const historyConfirmVisible = ref(false);
// Keep the mobile surface intact until its exit animation finishes.
const expanded = computed(() => (isMobile.value ? rendered.value : active.value));
const searchHotLoading = ref(false);
const searchData = reactive({ hot: [], suggest: {} });
let suggestTimer;
let suggestGeneration = 0;
let animation;
let companions = [];
let animationGeneration = 0;
let suspended = false;

const getSearchHotData = async () => {
  if (searchHotLoading.value || searchData.hot.length) return;
  searchHotLoading.value = true;
  try {
    searchData.hot = (await getSearchHot()).data ?? [];
  } catch (error) {
    console.warn("[search] hot searches failed", error);
  } finally {
    searchHotLoading.value = false;
  }
};
const getSearchSuggestData = async (query, generation) => {
  try {
    const response = await getSearchSuggest(query);
    if (generation === suggestGeneration && inputValue.value.trim() === query)
      searchData.suggest = response.result ?? {};
  } catch (error) {
    if (generation === suggestGeneration) searchData.suggest = {};
    console.warn("[search] suggestions failed", error);
  }
};
const openSearchPanel = (event) => {
  if (active.value || (event?.type === "focus" && isRestoringSourceFocus())) return;
  void navigation.openSearch(
    isMobile.value
      ? searchAnchorRef.value?.querySelector(".search-trigger")
      : (event?.currentTarget ?? searchRootRef.value),
  );
};
const closeSearchPanelState = () => {
  searchInpRef.value?.blur();
  navigation.closeTop("search");
};
const toggleSearchPanel = (event) =>
  active.value ? closeSearchPanelState() : openSearchPanel(event);
const toSearch = (value, type, event) => {
  searchInpRef.value?.blur();
  if (type === 0) {
    const query = String(value ?? "").trim();
    if (!query) return;
    inputValue.value = query;
    music.setSearchHistory(query);
    void navigation.replacePage({ path: "/search/songs", query: { keywords: query, page: 1 } });
    return;
  }
  const path = { 1: "/song", 10: "/album", 100: "/artist", 1000: "/playlist" }[type];
  if (path)
    void navigation.openPage(
      { path, query: { id: value, ...(type === 1000 ? { page: 1 } : {}) } },
      { origin: event },
    );
};
const inputkeydown = (event) => {
  if (event.key === "Enter" && !event.isComposing) toSearch(inputValue.value, 0);
};
const closeSearchPanel = (event) => {
  if (!active.value || isMobile.value || searchRootRef.value?.contains(event.target)) return;
  // The confirmation popover is teleported to <body>; a click inside it is not
  // an outside click and must not collapse the search panel underneath.
  if (event.target instanceof Element && event.target.closest(".history-confirm")) return;
  closeSearchPanelState();
};
const clearHistory = () => {
  music.setSearchHistory(null, true);
  historyConfirmVisible.value = false;
  $message.success(t("general.message.deleteSuccess"));
};

// Mobile: the layer fades over the page while its field grows out of the Nav button, like a
// native search bar. Clipping the whole layer instead wiped a hard edge across the page and,
// on close, collapsed onto the layer's own white field rather than the button it came from.
// The visible list's sections and first rows, which cascade in after the field.
const CASCADE_ROWS =
  ":scope > .list .suggest-tip, :scope > .list .history-list, :scope > .list .hot-list .list-title, :scope > .list .hot-item, :scope > .list .suggest-item";
const CASCADE_LIMIT = 10;
const motionParts = () => {
  const root = searchRootRef.value;
  return {
    root,
    field: root?.querySelector(".search-toolbar .input"),
    rest: root
      ? [...root.querySelectorAll(":scope > .search-toolbar .search-cancel-slot, :scope > .list")]
      : [],
    rows: root
      ? [...root.querySelectorAll(CASCADE_ROWS)]
          .filter((row) => row.getClientRects().length)
          .slice(0, CASCADE_LIMIT)
      : [],
  };
};
const cascade = (rows, delay) => {
  const duration = motionDuration(layerMotion.search.enter);
  return rows.map((row, index) =>
    animateMini(
      row,
      { opacity: [0, 1], transform: ["translateY(12px)", "translateY(0px)"] },
      {
        duration: duration * 0.75,
        delay: delay + index * motionDuration(layerMotion.search.stagger),
        ease: layerMotion.search.ease,
      },
    ),
  );
};
const finishMotion = () => {
  animationGeneration++;
  animation?.cancel();
  animation = undefined;
  companions.forEach((companion) => companion.cancel());
  companions = [];
  const { root, field, rest, rows } = motionParts();
  for (const element of [root, field, ...rest, ...rows]) {
    element?.style.removeProperty("opacity");
    element?.style.removeProperty("clip-path");
    element?.style.removeProperty("transform");
  }
  rendered.value = presented.value;
};
watch(
  presented,
  async (show) => {
    const generation = ++animationGeneration;
    // Reversal starts from where the running motion is; the clip is the field's own.
    const parts = motionParts();
    const from =
      animation && parts.root
        ? {
            opacity: Number(getComputedStyle(parts.root).opacity),
            clip: parts.field && getComputedStyle(parts.field).clipPath,
          }
        : undefined;
    animation?.cancel();
    animation = undefined;
    companions.forEach((companion) => companion.cancel());
    companions = [];
    const resume = suspended && show;
    suspended = !show && navigation.hasLayer("search");
    if (show) rendered.value = true;
    if (!isMobile.value || resume || suspended) {
      finishMotion();
      rendered.value = show;
      return;
    }
    await nextTick();
    const { root, field, rest, rows } = motionParts();
    if (generation !== animationGeneration || !root || !field) return;
    const anchor = searchAnchorRef.value?.querySelector(".search-trigger")?.getBoundingClientRect();
    const box = field.getBoundingClientRect();
    const inset = (value) => `${Math.max(0, value)}px`;
    const collapsed = anchor
      ? `inset(${inset(anchor.top - box.top)} ${inset(box.right - anchor.right)} ${inset(box.bottom - anchor.bottom)} ${inset(anchor.left - box.left)} round 999px)`
      : "inset(0px 0px 0px 100% round 999px)";
    const full = "inset(0px 0px 0px 0px round 999px)";
    const duration = motionDuration(show ? layerMotion.search.enter : layerMotion.search.exit);
    const options = {
      duration,
      ease: show ? layerMotion.search.ease : layerMotion.search.exitEase,
    };
    const opacity = [from?.opacity ?? (show ? 0 : 1), show ? 1 : 0];
    animation = animateMini(root, { opacity }, options);
    companions.push(
      animateMini(
        field,
        { clipPath: [from?.clip ?? (show ? collapsed : full), show ? full : collapsed] },
        options,
      ),
    );
    // Content follows the field instead of racing it: the panel fades in behind it, then its
    // rows cascade, so the eye lands on the field first and reads down from there.
    if (show) {
      for (const element of rest)
        companions.push(
          animateMini(
            element,
            { opacity: [0, 1] },
            { duration: duration * 0.5, delay: duration * 0.15 },
          ),
        );
      companions.push(...cascade(rows, duration * 0.2));
    }
    // Clean up only once the last row has landed, not when the layer's own fade ends.
    await Promise.allSettled([animation, ...companions]);
    if (generation === animationGeneration) finishMotion();
  },
  { immediate: true },
);
// The first open usually beats the hot list over the network; when it lands while the layer is
// up, its rows cascade in like the rest instead of replacing the placeholder in one frame.
watch(
  () => searchData.hot.length > 0,
  async (loaded) => {
    if (!loaded || !isMobile.value || !presented.value) return;
    await nextTick();
    const rows = motionParts().rows.filter((row) => row.closest(".hot-list"));
    cascade(rows, 0);
  },
);
watch(
  active,
  (show) => {
    if (show) {
      void getSearchHotData();
      nextTick(() => searchRootRef.value?.querySelector("input")?.focus({ preventScroll: true }));
    }
  },
  { immediate: true },
);
watch(
  [inputValue, active],
  ([value, show]) => {
    // Navigation can restore a query without writing through the input's setter.
    if (show) draft.value = value;
    clearTimeout(suggestTimer);
    const generation = ++suggestGeneration;
    const query = value.trim();
    if (!query) {
      searchData.suggest = {};
      return;
    }
    if (show) suggestTimer = setTimeout(() => getSearchSuggestData(query, generation), 250);
  },
  { immediate: true },
);
// The soft keyboard changes height without invalidating the search anchor.
useMotionInterruption(finishMotion, { viewport: "width" });
onMounted(() => {
  document.addEventListener("pointerdown", closeSearchPanel, true);
});
onBeforeUnmount(() => {
  finishMotion();
  clearTimeout(suggestTimer);
  suggestGeneration++;
  document.removeEventListener("pointerdown", closeSearchPanel, true);
});
</script>

<style lang="scss" scoped>
.search-anchor {
  position: relative;
  width: inherit;
  min-width: 0;
}

.searchInp {
  --search-text: var(--apple-text, var(--n-text-color));
  --search-secondary: var(--apple-secondary, var(--n-text-color-3));
  --search-surface-bg: var(
    --apple-elevated,
    color-mix(in srgb, var(--n-text-color) 6%, transparent)
  );
  --search-hover: var(--apple-hover, var(--n-border-color));
  position: relative;
  z-index: 1;
  width: clamp(200px, 22vw, 260px);
  display: flex;
  justify-content: flex-start;
  pointer-events: none;

  @media (max-width: 450px) {
    width: auto;
  }

  &.active {
    z-index: var(--z-search-overlay, 2200);
  }

  .input {
    // Keep the compact placeholder on one line in the narrow nav trigger.
    --n-font-size: 13px;
    --n-color: transparent;
    --n-color-focus: transparent;
    --n-color-hover: transparent;
    --n-border: 1px solid transparent;
    --n-border-hover: 1px solid transparent;
    --n-border-focus: 1px solid transparent;
    --n-border-radius: 10px;
    --n-box-shadow-focus: 0 0 0 3px color-mix(in srgb, var(--apple-blue) 16%, transparent);
    pointer-events: auto;
    width: 100%;
    height: 36px;
    overflow: hidden;
    background-color: var(--search-surface-bg) !important;
    box-shadow: none;
    transition:
      background-color var(--duration-150) var(--ease-out),
      box-shadow var(--duration-150) var(--ease-out);

    :deep(.n-input-wrapper) {
      background-color: transparent !important;
      padding-inline: 12px;
    }

    :deep(.n-input__input-el) {
      height: 36px;
      color: var(--search-text);
      caret-color: var(--apple-blue, var(--main-color));
    }

    :deep(.n-input__input),
    :deep(.n-input__suffix),
    :deep(.n-input__border),
    :deep(.n-input__state-border) {
      background-color: transparent !important;
    }

    :deep(.n-input__placeholder) {
      color: var(--search-secondary);
    }

    :deep(.n-input__prefix) {
      margin-right: 6px;

      .n-icon {
        color: var(--search-secondary);
        transition: color var(--duration-150) var(--ease-out);
      }
    }

    &.focus {
      background-color: var(--search-surface-bg) !important;
      box-shadow: 0 0 0 3px color-mix(in srgb, var(--apple-blue) 16%, transparent);

      :deep(.n-input__prefix) .n-icon {
        color: var(--apple-blue, var(--main-color));
      }
    }
  }

  .list {
    --n-color: transparent;
    --n-border-color: transparent;
    position: absolute;
    top: calc(var(--app-safe-area-top, 0px) + 42px);
    left: 0;
    z-index: var(--z-search-overlay, 2200);
    width: 320px;
    overflow: hidden;
    border: 1px solid var(--apple-separator, var(--border-color));
    border-radius: 14px;
    background-color: color-mix(
      in srgb,
      var(--apple-elevated, var(--app-shell-bg)) 94%,
      transparent
    );
    box-shadow: 0 18px 48px rgb(0 0 0 / 18%);
    -webkit-backdrop-filter: blur(24px) saturate(180%);
    backdrop-filter: blur(24px) saturate(180%);
    pointer-events: auto;

    :deep(.n-card__content) {
      background-color: transparent;
    }

    :deep(.n-scrollbar) {
      max-height: 68vh;
      background-color: transparent;
    }

    :deep(.n-scrollbar-rail) {
      width: 4px;
    }

    :deep(.n-scrollbar-content) {
      padding: 14px;
      background-color: transparent;
    }

    @media (max-width: 450px) {
      position: fixed;
      inset: auto;
      top: calc(var(--app-safe-area-top, 0px) + 56px);
      right: 12px;
      left: 12px;
      width: auto;
    }
  }

  .search-dropdown-enter-active,
  .search-dropdown-leave-active {
    transition:
      clip-path var(--duration-300) var(--ease-out),
      opacity var(--duration-200) var(--ease-out);
  }

  .search-dropdown-enter-from,
  .search-dropdown-leave-to {
    clip-path: inset(0 0 100% 0);
    opacity: 0;
  }

  .search-dropdown-enter-to,
  .search-dropdown-leave-from {
    clip-path: inset(0);
    opacity: 1;
  }

  .search-dropdown-leave-active {
    pointer-events: none;
  }
}

.searchInp.search-trigger {
  width: 100%;
  cursor: pointer;
  pointer-events: auto;

  .input {
    width: 36px;
    height: 36px;
    border-radius: var(--radius-pill);

    :deep(.n-input-wrapper) {
      justify-content: center;
      padding-inline: 0;
    }

    :deep(.n-input__prefix) {
      margin-right: 0;
    }

    :deep(.n-input__input),
    :deep(.n-input__suffix) {
      display: none;
    }
  }
}

.list-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 24px;
  margin: 0 2px 10px;
  color: var(--apple-secondary, var(--n-text-color-3)) !important;
  font-size: 12px !important;
  font-weight: 600;
  line-height: 1.2;
  letter-spacing: 0.01em;

  > span {
    color: inherit;
    font: inherit;
  }
}

.history-list {
  margin-bottom: 22px;

  .del {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-height: 28px;
    margin: 0 -4px 0 0;
    padding: 4px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: var(--apple-secondary, var(--n-text-color-3));
    font: inherit;
    font-size: 12px !important;
    font-weight: 500;
    line-height: 1;
    cursor: pointer;
    transition:
      color var(--duration-150) var(--ease-out),
      background-color var(--duration-150) var(--ease-out);

    .n-icon {
      margin: 0 !important;
      color: inherit;
    }

    &:hover {
      color: var(--apple-text, var(--n-text-color));
      background: var(--apple-hover, var(--n-border-color));
    }

    &:active {
      transform: none;
    }
  }
}

.history-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.history-chip {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  min-height: 30px;
  padding: 0 12px;
  overflow: hidden;
  border: 0;
  border-radius: 8px;
  background: color-mix(in srgb, var(--apple-text, var(--n-text-color)) 6%, transparent);
  color: var(--apple-text, var(--n-text-color));
  font: inherit;
  font-size: 13px;
  font-weight: 400;
  line-height: 1.2;
  white-space: nowrap;
  text-overflow: ellipsis;
  cursor: pointer;
  transition: background-color var(--duration-150) var(--ease-out);

  @media (hover: hover) {
    &:hover {
      background: color-mix(in srgb, var(--apple-text, var(--n-text-color)) 10%, transparent);
    }
  }

  &:active {
    transform: none;
  }
}

.history-confirm {
  width: 220px;
  padding: 14px;
  box-sizing: border-box;
  border: 1px solid var(--apple-separator, var(--border-color));
  border-radius: 14px;
  background: var(--apple-elevated, var(--app-shell-bg));
  color: var(--apple-text, var(--n-text-color));
  box-shadow: 0 18px 44px rgb(0 0 0 / 26%);

  &__text {
    display: block;
    font-size: 13px;
    line-height: 1.4;
  }

  &__actions {
    display: flex;
    justify-content: flex-end;
    gap: 6px;
    margin-top: 14px;
  }

  &__cancel,
  &__danger {
    height: 30px;
    padding: 0 12px;
    border: 0;
    border-radius: 8px;
    font: inherit;
    font-size: 13px;
    font-weight: 500;
    cursor: pointer;

    &:active {
      transform: none;
    }
  }

  &__cancel {
    background: color-mix(in srgb, var(--apple-text, var(--n-text-color)) 8%, transparent);
    color: var(--apple-text, var(--n-text-color));
  }

  &__danger {
    background: transparent;
    color: var(--apple-danger, #ff453a);

    @media (hover: hover) {
      &:hover {
        background: color-mix(in srgb, var(--apple-danger, #ff453a) 12%, transparent);
      }
    }
  }
}

.hot-list {
  .list-title {
    margin-bottom: 4px;
  }
}

.hot-item {
  display: grid;
  grid-template-columns: 24px minmax(0, 1fr);
  align-items: center;
  gap: 8px;
  min-height: 44px;
  margin: 0 !important;
  padding: 4px 4px !important;
  border-radius: 8px;
  cursor: pointer;
  transition: background-color var(--duration-150) var(--ease-out);

  @media (hover: hover) {
    &:hover {
      background-color: var(--apple-hover, var(--n-border-color)) !important;
    }
  }

  .num {
    width: auto !important;
    min-width: 0 !important;
    height: auto !important;
    margin: 0 !important;
    color: var(--apple-secondary, var(--n-text-color-3)) !important;
    font-size: 13px !important;
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    line-height: 1.2 !important;
    text-align: center;

    &.hot {
      color: var(--apple-text, var(--n-text-color)) !important;
      font-weight: 600;
    }
  }

  .title {
    display: flex !important;
    flex-direction: column;
    gap: 1px;
    flex: 1;
    min-width: 0;
  }

  .name {
    display: flex !important;
    flex-direction: row;
    align-items: center;
    min-width: 0;
    color: var(--apple-text, var(--n-text-color));
    font-size: 14px !important;
    font-weight: 500;
    line-height: 1.35;

    .label {
      min-width: 0;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }

    .tag {
      flex: 0 0 auto;
      display: inline-flex;
      align-items: center;
      height: 16px;
      margin-left: 6px;
      padding: 0 5px;
      border: 0;
      border-radius: 4px;
      background: color-mix(in srgb, var(--apple-text, var(--n-text-color)) 8%, transparent);
      color: var(--apple-secondary, var(--n-text-color-3));
      font-size: 9px;
      font-weight: 700;
      line-height: 1;
      letter-spacing: 0.04em;
      transform: none;
    }
  }

  .tip {
    overflow: hidden;
    color: var(--apple-secondary, var(--n-text-color-3)) !important;
    font-size: 12px !important;
    line-height: 1.3;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
}

.suggest-tip,
.suggest-all .loading {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  padding: 12px 4px;
  color: var(--apple-secondary, var(--n-text-color-3));
  font-size: 13px;

  .n-icon {
    margin: 0 !important;
    color: inherit;
  }
}

.suggest-all {
  .suggest-item {
    margin-bottom: 18px;

    &:last-child {
      margin-bottom: 0;
    }

    .type {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-bottom: 6px;
      color: var(--apple-secondary, var(--n-text-color-3));

      .n-icon {
        margin: 0;
        color: currentColor;
      }

      .name {
        margin-left: 0;
        color: currentColor;
        font-size: 12px;
        font-weight: 600;
      }
    }

    .names {
      display: block;
      min-height: 36px;
      margin: 0 -6px;
      padding: 8px 6px;
      border-radius: 8px;
      color: var(--apple-text, var(--n-text-color));
      font-size: 14px;
      line-height: 1.4;
      cursor: pointer;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
      transition: background-color var(--duration-150) var(--ease-out);

      @media (hover: hover) {
        &:hover {
          background: var(--apple-hover, var(--n-border-color));
        }
      }

      &:active {
        transform: none;
      }
    }
  }
}

.search-toolbar {
  display: flex;
  align-items: center;
  width: 100%;
}

.search-cancel-slot {
  display: grid;
  grid-template-columns: 0fr;
  flex: 0 0 auto;
  opacity: 0;

  @media (min-width: 769px) {
    transition:
      grid-template-columns var(--duration-300) var(--ease-out),
      opacity var(--duration-200) var(--ease-out);
  }

  &.show {
    grid-template-columns: 1fr;
    opacity: 1;
  }
}

.search-cancel-clip {
  min-width: 0;
  overflow: hidden;
}

.search-cancel {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  min-width: 44px;
  min-height: 44px;
  margin-left: 8px;
  padding: 0 8px;
  border: 0;
  border-radius: var(--radius-pill);
  background: transparent;
  color: var(--apple-blue, var(--main-color));
  font: inherit;
  font-size: 15px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;
  pointer-events: auto;

  &:active {
    transform: none;
  }
}

.searchInp:not(.mobile-search-layer) .search-cancel {
  min-width: 40px;
  min-height: 32px;
  font-size: 12px;
}

.searchInp.mobile-search-layer {
  position: fixed;
  inset: 0;
  z-index: 2200;
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100dvh;
  padding: calc(var(--app-safe-area-top, 0px) + 10px) 16px
    max(16px, var(--app-safe-area-bottom, 0px));
  box-sizing: border-box;
  overflow: hidden;
  background: var(--apple-bg, var(--app-shell-bg, #fff));
  pointer-events: auto;

  .search-toolbar {
    flex: 0 0 auto;
    min-height: 44px;
    margin-bottom: 10px;
  }

  .input,
  .input.focus {
    width: 100%;
    min-width: 0;
    height: 42px;
    flex: 1;
    --n-border-radius: 12px;
    --n-border: 1px solid transparent;
    --n-border-focus: 1px solid color-mix(in srgb, var(--apple-blue) 45%, transparent);
    box-shadow: none;
  }

  .input {
    --n-font-size: 15px;

    :deep(.n-input-wrapper) {
      padding-inline: 12px;
    }

    :deep(.n-input__input-el) {
      height: 42px;
    }
  }

  .list {
    position: relative;
    inset: auto;
    flex: 1;
    width: 100%;
    min-height: 0;
    border: 0;
    border-radius: 0;
    background: transparent;
    box-shadow: none;
    -webkit-backdrop-filter: none;
    backdrop-filter: none;

    :deep(.n-card__content) {
      display: flex;
      flex-direction: column;
      height: 100%;
      min-height: 0;
    }

    :deep(.n-scrollbar) {
      height: 100%;
      max-height: none;
    }

    :deep(.n-scrollbar-content) {
      padding: 0 2px 24px;
    }
  }

  .history-chip {
    min-height: 32px;
  }

  .hot-item,
  .suggest-all .names {
    min-height: 44px;
    box-sizing: border-box;
  }
}
</style>
