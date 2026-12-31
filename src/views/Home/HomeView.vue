<template>
  <div ref="homeRoot" class="home">
    <header class="home-header">
      <span class="date s-label">{{ dateText }}</span>
      <h1>{{ greetingText }}</h1>
    </header>

    <section v-if="setting.bannerShow" class="banner-section">
      <Banner />
    </section>

    <section class="featured-section">
      <div class="section-heading">
        <div>
          <span class="section-kicker s-label">{{ $t("home.kicker.featured") }}</span>
          <h2>{{ $t("home.title.forYou") }}</h2>
        </div>
      </div>

      <div class="featured-grid">
        <PaDailySongs class="daily-feature" />
        <PaPersonalFm class="fm-feature" />
        <PaRadar class="radar-feature" />
        <PaLikeSongs class="like-feature" />
      </div>
    </section>

    <section class="feed-section">
      <div class="section-heading feed-heading">
        <div>
          <span class="section-kicker s-label">{{ $t("home.kicker.explore") }}</span>
          <h2>{{ $t("home.title.exclusive") }}</h2>
        </div>
        <nav class="feed-links" :aria-label="$t('home.title.exclusive')">
          <button
            type="button"
            @click="navigation.openPage('/discover/playlists?page=1', { origin: $event })"
          >
            {{ $t("home.title.playlists") }}
          </button>
          <button
            type="button"
            @click="navigation.openPage('/discover/artists?page=1', { origin: $event })"
          >
            {{ $t("home.title.artists") }}
          </button>
          <button
            type="button"
            @click="navigation.openPage('/new-album?page=1', { origin: $event })"
          >
            {{ $t("home.title.newAlbum") }}
          </button>
        </nav>
      </div>

      <div v-if="isLoading" class="feed-loading" aria-hidden="true">
        <div v-for="row in 2" :key="row" class="feed-row">
          <n-skeleton text style="width: 140px; height: 22px; margin-bottom: 16px" />
          <div class="feed-scroller">
            <div v-for="index in 6" :key="index" class="media-card">
              <n-skeleton class="skeleton-cover" :sharp="false" />
              <n-skeleton text style="width: 78%; margin-top: 10px" />
              <n-skeleton text style="width: 52%" />
            </div>
          </div>
        </div>
      </div>

      <div v-else class="feed-rows">
        <section v-if="newSongsData.length" class="hot-tracks-section">
          <header class="feed-row-header">
            <div>
              <span class="s-label">{{ $t("home.modules.hotTracks.eyebrow") }}</span>
              <h3>{{ $t("home.modules.hotTracks.title") }}</h3>
            </div>
            <span>{{ $t("home.modules.hotTracks.subtitle") }}</span>
          </header>
          <div class="hot-tracks-card">
            <div class="hot-tracks-card__list">
              <button
                v-for="(song, index) in newSongsData.slice(0, 5)"
                :key="song.id"
                type="button"
                class="hot-track"
                @click="playHotTrack(song)"
              >
                <span class="hot-track__index s-num">{{ String(index + 1).padStart(2, "0") }}</span>
                <img
                  :src="normalizeCover(song.album?.picUrl, 160)"
                  :alt="song.name"
                  loading="lazy"
                  @error="useFallbackCover"
                />
                <span class="hot-track__copy">
                  <strong>{{ song.name }}</strong>
                  <small>{{ getArtistNames(song) }}</small>
                </span>
                <n-icon class="hot-track__play" :component="PlayArrowRound" size="20" />
              </button>
            </div>
          </div>
        </section>

        <section v-for="row in feedRows" :key="row.type" :class="['feed-row', row.type]">
          <header class="feed-row-header">
            <h3>{{ row.title }}</h3>
            <span>{{ row.subtitle }}</span>
          </header>
          <div class="feed-scroller">
            <article
              v-for="item in row.items"
              :key="`${item.type}-${item.id}`"
              class="media-card"
              :class="item.type"
              role="link"
              tabindex="0"
              :data-navigation-identity="`${item.type}:${item.id}`"
              :data-navigation-decoration="item.type === 'artist' ? 'surface' : undefined"
              @click="openStreamItem(item, $event)"
              @keydown.enter="openStreamItem(item, $event)"
              @keydown.space.prevent="openStreamItem(item, $event)"
            >
              <div class="feed-artwork" data-navigation-cover>
                <img
                  :src="item.cover"
                  :alt="item.name"
                  :data-navigation-shared-image="item.type === 'artist' ? '' : undefined"
                  loading="lazy"
                  decoding="async"
                  @error="useFallbackCover"
                />
                <button
                  v-if="item.type === 'album' || item.type === 'playlist'"
                  type="button"
                  class="feed-play"
                  :aria-label="$t('general.name.play')"
                  @click.stop="playStreamItem(item)"
                  @keydown.enter.stop
                  @keydown.space.stop.prevent
                >
                  <n-icon :component="PlayArrowRound" size="37" />
                </button>
              </div>
              <div class="feed-copy">
                <h3 data-navigation-title>{{ item.name }}</h3>
                <span v-if="item.meta">{{ item.meta }}</span>
              </div>
            </article>
          </div>
        </section>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import gsap from "gsap";
import { PlayArrowRound } from "@vicons/material";
import { getArtistList } from "@/api/artist";
import { getNewAlbum, getPersonalized } from "@/api/home";
import Banner from "@/components/Banner/index.vue";
import PaDailySongs from "@/components/Personalized/PaDailySongs.vue";
import PaLikeSongs from "@/components/Personalized/PaLikeSongs.vue";
import PaPersonalFm from "@/components/Personalized/PaPersonalFm.vue";
import PaRadar from "@/components/Personalized/PaRadar.vue";
import { musicStore, settingStore } from "@/store";
import type { SongData } from "@/store/musicTypes";
import { asRawEntry } from "@/utils/rawEntry";
import { formatNumber, getSongTime } from "@/utils/timeTools";
import { useLayerNavigation } from "@/utils/navigation";
import { prefersReducedMotion } from "@/utils/ui/reducedMotion";
import { usePlayCollection } from "@/composables/usePlayCollection";

type StreamItemType = "playlist" | "album" | "artist";

interface StreamItem {
  type: StreamItemType;
  id: number;
  cover: string;
  name: string;
  meta?: string;
}

const FALLBACK_COVER = "/images/pic/pic.jpg";

const setting = settingStore();
const music = musicStore();
const navigation = useLayerNavigation();
const homeRoot = ref<HTMLElement>();
let introduction: gsap.Context | undefined;
const { t, locale } = useI18n();
const playlistsData = ref<StreamItem[]>([]);
const albumsData = ref<StreamItem[]>([]);
const artistsData = ref<StreamItem[]>([]);
const newSongsData = ref<SongData[]>([]);
const isLoading = ref(true);
const { playAlbumById, playPlaylistById } = usePlayCollection();

const greetingText = computed(() => {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) return t("home.greeting.morning");
  if (hour >= 12 && hour < 18) return t("home.greeting.afternoon");
  return t("home.greeting.evening");
});

const dateText = computed(() =>
  new Intl.DateTimeFormat(locale.value, {
    month: "long",
    day: "numeric",
    weekday: "long",
  }).format(new Date()),
);

const feedRows = computed(() => [
  {
    type: "album" as const,
    title: t("home.title.newAlbum"),
    subtitle: t("general.name.album"),
    items: albumsData.value,
  },
  {
    type: "playlist" as const,
    title: t("home.title.playlists"),
    subtitle: t("general.name.playlist"),
    items: playlistsData.value,
  },
  {
    type: "artist" as const,
    title: t("home.title.artists"),
    subtitle: t("general.name.artists"),
    items: artistsData.value,
  },
]);

const normalizeCover = (url?: string, size = 480) => {
  if (!url) return FALLBACK_COVER;
  return `${url.replace(/^http:/, "https:")}?param=${size}y${size}`;
};

const useFallbackCover = (event: Event) => {
  const image = event.currentTarget;
  if (image instanceof HTMLImageElement && !image.src.endsWith(FALLBACK_COVER)) {
    image.src = FALLBACK_COVER;
  }
};

const getStreamData = async () => {
  isLoading.value = true;
  const [playlists, albums, artists, newSongs] = await Promise.allSettled([
    getPersonalized(null, 12),
    getNewAlbum(),
    getArtistList(-1, -1, 8),
    getPersonalized("newsong", 10),
  ]);

  if (playlists.status === "fulfilled") {
    playlistsData.value = (playlists.value.result ?? []).map((item: any) => ({
      type: "playlist",
      id: item.id,
      cover: normalizeCover(item.picUrl, 720),
      name: item.name,
      meta: `▶ ${formatNumber(item.playCount)}`,
    }));
  }
  if (albums.status === "fulfilled") {
    albumsData.value = (albums.value.albums ?? []).slice(0, 12).map((item: any) => ({
      type: "album",
      id: item.id,
      cover: normalizeCover(item.picUrl, 720),
      name: item.name,
      meta: item.artist?.name,
    }));
  }
  if (artists.status === "fulfilled") {
    artistsData.value = (artists.value.artists ?? []).map((item: any) => ({
      type: "artist",
      id: item.id,
      cover: normalizeCover(item.img1v1Url, 320),
      name: item.name,
      meta: t("general.name.songSize", { size: item.musicSize }),
    }));
  }
  if (newSongs.status === "fulfilled") {
    newSongsData.value = (newSongs.value.result ?? []).map((item: any, index: number) => {
      const rawSong = item.song ?? item;
      const album = rawSong.album ?? rawSong.al ?? {};
      return asRawEntry({
        id: item.id ?? rawSong.id,
        name: item.name ?? rawSong.name,
        artist: rawSong.artists ?? rawSong.ar ?? [],
        album: {
          ...album,
          picUrl: album.picUrl ?? item.picUrl ?? FALLBACK_COVER,
        },
        alia: rawSong.alias ?? rawSong.alia ?? [],
        time: getSongTime(rawSong.duration ?? rawSong.dt ?? 0),
        fee: rawSong.fee ?? 0,
        mv: rawSong.mvid ?? rawSong.mv ?? null,
        num: index + 1,
      });
    });
  }
  isLoading.value = false;
};

const getArtistNames = (song: SongData) =>
  song.artist
    ?.map((artist) => artist.name)
    .filter(Boolean)
    .join(" / ") || "-";

const playHotTrack = (song: SongData) => {
  music.setPersonalFmMode(false);
  music.setPlaylists(newSongsData.value);
  music.addSongToPlaylists(song);
  music.setPlayState(true);
};

const openStreamItem = (item: StreamItem, origin: Event) => {
  void navigation.openPage(
    {
      path: `/${item.type}`,
      query: { id: item.id, ...(item.type === "playlist" ? { page: 1 } : {}) },
    },
    {
      origin,
      kind: "card",
      identity: `${item.type}:${item.id}`,
    },
  );
};

const playStreamItem = (item: StreamItem) => {
  if (item.type === "album") void playAlbumById(item.id);
  else if (item.type === "playlist") void playPlaylistById(item.id);
};

onMounted(() => {
  if (typeof $setSiteTitle !== "undefined") $setSiteTitle(import.meta.env.VITE_SITE_TITLE);
  void getStreamData();

  if (window.innerWidth > 768 && !prefersReducedMotion()) {
    introduction = gsap.context(
      () =>
        gsap.from(".home > section, .home-header", {
          opacity: 0,
          y: 18,
          duration: 0.42,
          stagger: 0.08,
          ease: "power2.out",
          clearProps: "opacity,transform",
        }),
      homeRoot.value,
    );
  }
});

onBeforeUnmount(() => {
  introduction?.revert();
});
</script>

<style lang="scss" scoped>
.home {
  container: home / inline-size;
  display: flex;
  flex-direction: column;
  gap: 34px;
  padding: 6px 0 36px;
}

.home-header {
  .date {
    color: var(--apple-secondary, var(--n-text-color-3));
  }

  h1 {
    margin: 6px 0 0;
    font-size: clamp(2rem, 3.2vw, 2.5rem);
    font-weight: 700;
    line-height: 1.1;
    letter-spacing: -0.03em;
  }
}

.banner-section {
  overflow: hidden;
  border-radius: 8px;
}

.section-heading {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 20px;
  margin-bottom: 14px;

  h2 {
    margin: 4px 0 0;
    font-size: 1.375rem;
    font-weight: 700;
    line-height: 1.2;
    letter-spacing: -0.025em;
  }
}

.section-kicker {
  color: var(--apple-secondary, var(--n-text-color-3));
}

.featured-grid {
  display: grid;
  grid-template-areas:
    "daily fm"
    "radar like";
  grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
  grid-template-rows: minmax(360px, auto) 118px;
  gap: 14px;
  align-items: stretch;

  > * {
    min-width: 0;
    min-height: 0;
    overflow: hidden;
  }

  .daily-feature {
    grid-area: daily;
  }

  .fm-feature {
    grid-area: fm;
  }

  .radar-feature {
    grid-area: radar;
  }

  .like-feature {
    grid-area: like;
  }
}

.feed-heading {
  margin-bottom: 16px;
}

.feed-links {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 4px;

  button {
    padding: 6px 10px;
    color: var(--apple-secondary, var(--n-text-color-2));
    font: inherit;
    font-size: 0.8125rem;
    font-weight: 500;
    border: 0;
    border-radius: 999px;
    background: transparent;
    cursor: pointer;
    transition:
      color var(--duration-150) var(--ease-out),
      background-color var(--duration-150) var(--ease-out);

    &:hover,
    &:focus-visible {
      color: var(--apple-text, var(--n-text-color));
      background: var(--apple-hover, var(--n-border-color));
    }
  }
}

.feed-rows {
  display: flex;
  flex-direction: column;
  gap: 30px;
}

.feed-row {
  min-width: 0;
}

.feed-row-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;

  > div {
    min-width: 0;
  }

  h3 {
    margin: 2px 0 0;
    font-size: 1.375rem;
    font-weight: 700;
    line-height: 1.2;
    letter-spacing: -0.025em;
  }

  > span {
    color: var(--apple-secondary, var(--n-text-color-3));
    font-size: 0.8125rem;
    white-space: nowrap;
  }
}

.feed-scroller {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: clamp(148px, 15.5vw, 190px);
  gap: 20px;
  overflow-x: auto;
  padding: 2px 2px 8px;
  scroll-snap-type: x proximity;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }
}

.media-card {
  min-width: 0;
  cursor: pointer;
  outline: none;
  scroll-snap-align: start;

  .feed-artwork {
    position: relative;
    width: 100%;
    aspect-ratio: 1;
    overflow: hidden;
    border-radius: 8px;
    background: var(--apple-elevated, color-mix(in srgb, var(--n-text-color) 6%, transparent));
  }

  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  &.artist .feed-artwork {
    border-radius: 50%;
  }

  .feed-copy {
    padding-top: 8px;

    h3 {
      margin: 0;
      overflow: hidden;
      color: var(--apple-text, var(--n-text-color));
      font-size: 0.875rem;
      font-weight: 500;
      line-height: 1.3;
      white-space: nowrap;
      text-overflow: ellipsis;
    }

    span {
      display: block;
      margin-top: 2px;
      overflow: hidden;
      color: var(--apple-secondary, var(--n-text-color-3));
      font-size: 0.8125rem;
      line-height: 1.35;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
  }

  &:focus-visible .feed-artwork {
    outline: 2px solid var(--apple-blue, var(--main-color));
    outline-offset: 2px;
  }
}

.hot-tracks-section {
  min-width: 0;
}

.hot-tracks-card {
  padding: 8px 10px;
  box-sizing: border-box;
  border-radius: 12px;
  background: var(--apple-elevated, color-mix(in srgb, var(--n-text-color) 4%, transparent));
}

.hot-tracks-card__list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 18px;
}

.hot-track {
  display: grid;
  grid-template-columns: 24px 44px minmax(0, 1fr) 28px;
  align-items: center;
  gap: 10px;
  width: 100%;
  min-width: 0;
  padding: 8px 8px;
  color: inherit;
  font: inherit;
  text-align: left;
  border: 0;
  border-radius: 8px;
  background: transparent;
  cursor: pointer;
  transition: background-color var(--duration-150) var(--ease-out);

  img {
    display: block;
    width: 44px;
    height: 44px;
    object-fit: cover;
    border-radius: 5px;
  }

  &:hover {
    background: var(--apple-hover, var(--n-border-color));

    .hot-track__play,
    strong {
      color: var(--apple-text, var(--n-text-color));
    }
  }
}

.hot-track__index {
  color: var(--apple-secondary, var(--n-text-color-3));
  font-size: 0.75rem;
  text-align: center;
}

.hot-track__copy {
  display: flex;
  flex-direction: column;
  min-width: 0;

  strong,
  small {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  strong {
    font-size: 0.875rem;
    font-weight: 500;
    transition: color var(--duration-150) var(--ease-out);
  }

  small {
    margin-top: 2px;
    color: var(--apple-secondary, var(--n-text-color-3));
    font-size: 0.75rem;
  }
}

.hot-track__play {
  color: var(--apple-secondary, var(--n-text-color-3));
}

.feed-loading .skeleton-cover {
  width: 100%;
  aspect-ratio: 1;
  height: auto;
  border-radius: 8px;
}

@container home (max-width: 1100px) {
  .featured-grid {
    grid-template-rows: minmax(340px, auto) 118px;
  }

  .feed-scroller {
    grid-auto-columns: clamp(144px, 19vw, 180px);
  }
}

@container home (max-width: 880px) {
  .featured-grid {
    grid-template-areas:
      "daily"
      "fm"
      "radar"
      "like";
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto;

    .daily-feature {
      min-height: 300px;
    }

    .fm-feature {
      min-height: 168px;
    }

    .radar-feature,
    .like-feature {
      min-height: 96px;
    }
  }
}

@container home (max-width: 760px) {
  .home {
    gap: 28px;
    padding-bottom: 28px;
  }

  .section-heading {
    align-items: flex-start;
    flex-direction: column;
    gap: 10px;
  }

  .feed-links {
    width: 100%;
    justify-content: flex-start;
    flex-wrap: nowrap;
    overflow-x: auto;
    scrollbar-width: none;

    &::-webkit-scrollbar {
      display: none;
    }

    button {
      flex: none;
      min-height: 34px;
    }
  }

  .feed-scroller {
    grid-auto-columns: 144px;
    gap: 14px;
  }

  .hot-tracks-card__list {
    grid-template-columns: minmax(0, 1fr);
  }
}

@container home (max-width: 520px) {
  .home-header h1 {
    font-size: 2rem;
  }

  .section-heading h2,
  .feed-row-header h3 {
    font-size: 1.25rem;
  }

  .featured-grid {
    gap: 12px;
  }

  .feed-scroller {
    grid-auto-columns: 138px;
    gap: 12px;
  }

  .hot-track {
    grid-template-columns: 20px 42px minmax(0, 1fr) 24px;

    img {
      width: 42px;
      height: 42px;
    }
  }
}
</style>
