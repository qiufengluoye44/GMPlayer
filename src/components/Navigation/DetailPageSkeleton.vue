<template>
  <div class="detail-skeleton" :class="kind" aria-busy="true">
    <div class="detail-header">
      <div class="detail-cover" data-navigation-cover="page">
        <img
          v-if="preview?.image"
          :src="preview.image"
          :data-navigation-shared-image="kind === 'artist' ? '' : undefined"
          alt=""
        />
        <n-skeleton v-else :sharp="false" width="100%" height="100%" />
      </div>
      <div class="detail-meta">
        <span class="detail-kind">{{
          $t(kind === "artist" ? "general.name.artists" : `general.name.${kind}`)
        }}</span>
        <span v-if="preview?.title" class="detail-name" data-navigation-title="page">{{
          preview.title.text
        }}</span>
        <n-skeleton v-else class="detail-name-placeholder" :sharp="false" />
        <n-skeleton class="creator-placeholder" width="160px" height="20px" />
        <n-skeleton class="stats-placeholder" width="220px" height="16px" />
        <n-skeleton text :repeat="2" />
        <div class="actions-placeholder">
          <n-skeleton :sharp="false" width="112px" height="38px" />
          <n-skeleton :sharp="false" width="38px" height="38px" />
        </div>
      </div>
    </div>

    <!-- 艺人页：内容区是「最新发行 + 热门歌曲」总览，而不是一张纯歌曲表 -->
    <template v-if="kind === 'artist'">
      <div class="tabs-placeholder" aria-hidden="true">
        <n-skeleton :sharp="false" width="58px" height="14px" />
        <n-skeleton :sharp="false" width="40px" height="14px" />
        <n-skeleton :sharp="false" width="28px" height="14px" />
      </div>
      <div class="overview-placeholder" aria-hidden="true">
        <div class="overview-card">
          <n-skeleton class="overview-cover" :sharp="false" />
          <div class="overview-copy">
            <n-skeleton :sharp="false" width="64px" height="11px" />
            <n-skeleton :sharp="false" width="76%" height="18px" />
            <n-skeleton :sharp="false" width="42px" height="11px" />
          </div>
        </div>
        <div class="ranking-placeholder">
          <n-skeleton class="ranking-title" :sharp="false" width="88px" height="16px" />
          <div v-for="row in 4" :key="row" class="ranking-row">
            <n-skeleton class="ranking-cover" :sharp="false" />
            <div class="ranking-copy">
              <n-skeleton
                :sharp="false"
                :width="titleWidths[(row + 2) % titleWidths.length]"
                height="12px"
              />
              <n-skeleton
                :sharp="false"
                :width="albumWidths[row % albumWidths.length]"
                height="10px"
              />
            </div>
            <n-skeleton circle width="24px" height="24px" />
          </div>
        </div>
      </div>
    </template>

    <!-- 专辑 / 歌单页：搜索筛选、列头与歌曲行都按 DataLists 的当前布局 -->
    <div v-else class="detail-list" aria-hidden="true">
      <div class="toolbar-placeholder">
        <n-skeleton class="search-placeholder" :sharp="false" />
      </div>
      <div class="head-placeholder">
        <span class="head-lead"></span>
        <n-skeleton class="head-name" :sharp="false" width="36px" height="10px" />
        <n-skeleton
          v-if="kind === 'playlist'"
          class="head-album"
          :sharp="false"
          width="28px"
          height="10px"
        />
        <span class="head-action"></span>
        <n-skeleton class="head-time" :sharp="false" width="24px" height="10px" />
      </div>
      <div class="detail-rows">
        <div v-for="row in 8" :key="row" class="detail-row">
          <div class="row-lead">
            <n-skeleton :sharp="false" :width="row > 9 ? '18px' : '12px'" height="10px" />
          </div>
          <div class="row-name">
            <n-skeleton :sharp="false" :width="titleWidths[row - 1]" height="12px" />
          </div>
          <div v-if="kind === 'playlist'" class="row-album">
            <n-skeleton
              :sharp="false"
              :width="albumWidths[(row - 1) % albumWidths.length]"
              height="11px"
            />
            <n-skeleton
              :sharp="false"
              :width="albumWidths[(row + 1) % albumWidths.length]"
              height="11px"
            />
          </div>
          <span class="row-action"></span>
          <div class="row-time">
            <n-skeleton :sharp="false" width="26px" height="10px" />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { inject } from "vue";
import { pageSourceKey } from "@/utils/navigation/sources";

defineProps<{ kind: "album" | "playlist" | "artist" }>();
const preview = inject(pageSourceKey, undefined);

// Fixed pseudo-random bar widths so rows read like real titles without any data.
const titleWidths = ["46%", "62%", "38%", "54%", "70%", "42%", "58%", "48%"];
const albumWidths = ["72%", "56%", "66%", "44%"];
</script>

<style scoped lang="scss">
.detail-skeleton {
  display: flex;
  flex-direction: column;
  gap: 22px;
  padding: 10px clamp(16px, 3vw, 36px) 36px;
}
.detail-header {
  display: grid;
  // Matches the live detail headers: a 260px artwork column, then the copy.
  grid-template-columns: 260px minmax(0, 1fr);
  align-items: center;
  gap: clamp(22px, 2.5vw, 34px);
  padding: 18px 2px 10px;
}
.detail-skeleton.album .detail-cover {
  // Album keeps the exposed-record gutter inside the same 260px column.
  width: calc(100% / 1.16);
  margin-inline-end: calc(100% * 0.16 / 1.16);
}
.detail-cover {
  width: 100%;
  aspect-ratio: 1;
  border-radius: var(--radius-md);
  overflow: hidden;
  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
}
.detail-skeleton.artist .detail-cover {
  overflow: visible;
  border-radius: 0;
  img {
    border-radius: var(--radius-md);
  }
}
.detail-meta {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.detail-kind {
  margin-bottom: 7px;
  color: var(--n-text-color-3);
  font-size: 11px;
  font-weight: 700;
  line-height: 1;
}
.detail-name {
  display: -webkit-box;
  overflow: hidden;
  overflow-wrap: anywhere;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  font-size: clamp(32px, 5vw, 56px);
  font-weight: 700;
  line-height: normal;
}
.detail-name-placeholder {
  width: 80%;
  height: 48px;
}
.creator-placeholder {
  margin-top: 10px;
}
.stats-placeholder {
  margin-block: 18px;
}
.actions-placeholder {
  display: flex;
  gap: 14px;
  margin-top: 16px;
}

/* ── Album / Playlist list ──────────────────────────────────────────── */

.detail-list {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.toolbar-placeholder {
  display: flex;
  justify-content: flex-end;
  margin: 2px 0 12px;
}

.search-placeholder {
  width: 220px;
  height: 36px;
  border-radius: 10px;
}

// Mirrors DataLists `.song-list-head` column widths.
.head-placeholder {
  display: flex;
  align-items: center;
  padding: 0 12px 10px;
}
.head-lead {
  width: 38px;
  min-width: 38px;
  margin-right: 14px;
}
.head-name {
  flex: 1;
  min-width: 0;
}
.head-album {
  flex: 1;
  min-width: 0;
  margin-right: 14px;
}
.head-action {
  flex: 0 0 76px;
}
.head-time {
  flex: 0 0 46px;
}

.detail-rows {
  overflow: hidden;
  border-radius: var(--radius-md);
}
.detail-row {
  display: flex;
  align-items: center;
  min-height: 54px;
  padding: 0 12px;
}
.detail-skeleton.playlist .detail-row {
  min-height: 82px;
}
.row-lead {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 38px;
  margin-right: 14px;
}
.row-name {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
}
.row-album {
  flex: 1;
  min-width: 0;
  margin-right: 14px;
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.row-action {
  flex: 0 0 76px;
}
.row-time {
  flex: 0 0 46px;
  display: flex;
  justify-content: flex-end;
}

/* ── Artist overview ───────────────────────────────────────────────── */

.tabs-placeholder {
  display: flex;
  align-items: center;
  gap: 28px;
  height: 32px;
  padding: 0 16px;
  border-bottom: 1px solid var(--n-border-color);
}
.overview-placeholder {
  display: grid;
  grid-template-columns: minmax(0, 349fr) minmax(0, 727fr);
  gap: clamp(20px, 4vw, 45px);
  align-items: start;
}
.overview-card {
  display: flex;
  align-items: center;
  gap: 16px;
  min-height: 186px;
}
.overview-cover {
  flex: 0 0 40%;
  min-width: 0;
  aspect-ratio: 1;
  height: auto;
  border-radius: 10px;
}
.overview-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.ranking-placeholder {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.ranking-title {
  margin-bottom: 8px;
}
.ranking-row {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 52px;
}
.ranking-cover {
  flex: 0 0 40px;
  width: 40px;
  height: 40px;
  border-radius: 6px;
}
.ranking-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 7px;
}

@media (max-width: 768px) {
  .detail-skeleton {
    gap: 20px;
    padding: 0;
  }
  .detail-header {
    grid-template-columns: 1fr;
    align-items: start;
    gap: 16px;
    padding: 12px 0 18px;
  }
  .detail-cover {
    justify-self: center;
    width: min(72vw, 300px);
    margin-inline-end: 0;
  }
  .detail-skeleton.album .detail-cover {
    width: min(72vw, 300px);
    margin-inline-end: 0;
  }
  .detail-name {
    font-size: clamp(1.625rem, 7vw, 2.25rem);
    line-height: normal;
  }
  .detail-name-placeholder {
    height: 33px;
  }
  .creator-placeholder {
    margin-top: 9px;
  }

  .toolbar-placeholder {
    margin: 0 0 10px;
  }
  .search-placeholder {
    width: 100%;
    height: 40px;
  }
  .head-placeholder {
    display: none;
  }
  .detail-row,
  .detail-skeleton.playlist .detail-row {
    min-height: 60px;
    padding: 0 6px;
  }
  .row-lead {
    flex-basis: 42px;
    margin-right: 11px;
  }
  .row-album,
  .row-action,
  .row-time {
    display: none;
  }

  .overview-placeholder {
    grid-template-columns: 1fr;
    gap: 18px;
  }
  .overview-card {
    min-height: 0;
  }
  .ranking-row {
    min-height: 48px;
  }
}
</style>
