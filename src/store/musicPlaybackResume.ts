import { acceptHMRUpdate, defineStore } from "pinia";
import useMusicPersistedDataStore from "./musicPersistedData";
import {
  createDefaultPlaybackSnapshot,
  createDefaultPlaySongTime,
  type PlaySongTime,
} from "./musicTypes";

/** Restored progress is valid for one day; the queue and song info are kept regardless. */
export const PLAYBACK_STATE_TTL_MS = 24 * 60 * 60 * 1000;
const PLAYBACK_SNAPSHOT_KEY = "gmplayer-playback-snapshot";

const readSnapshotBackup = () => {
  try {
    const raw = window.localStorage.getItem(PLAYBACK_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed?.version !== 1 ||
      !Number.isFinite(parsed.updatedAt) ||
      !parsed.playSongTime ||
      typeof parsed.playSongTime !== "object"
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
};

const writeSnapshotBackup = (snapshot: {
  version: number;
  revision: number;
  songId: number | null;
  playSongIndex: number;
  playSongTime: PlaySongTime;
  updatedAt: number;
}) => {
  try {
    window.localStorage.setItem(PLAYBACK_SNAPSHOT_KEY, JSON.stringify(snapshot));
  } catch {
    // A tiny synchronous mirror; storage refusal only loses the unload fallback.
  }
};

export const useMusicPlaybackResumeStore = defineStore("musicPlaybackResume", () => {
  const persistedStore = useMusicPersistedDataStore();
  const legacy = persistedStore.persistData;
  const legacySong = legacy.playlists[legacy.playSongIndex];
  const session =
    legacy.playbackSnapshot ?? (legacy.playbackSnapshot = createDefaultPlaybackSnapshot());

  if (session.songId === null && legacySong) {
    session.songId = legacySong.id;
    session.playSongIndex = legacy.playSongIndex;
    session.playSongTime = {
      ...createDefaultPlaySongTime(),
      ...legacy.playSongTime,
    };
  }

  // `pagehide` cannot await IndexedDB. A tiny synchronous mirror captures the
  // last checkpoint so an immediate refresh still restores the exact position.
  const backup = readSnapshotBackup();
  if (backup && backup.updatedAt > session.updatedAt) {
    session.version = 1;
    session.revision = backup.revision;
    session.songId = backup.songId;
    session.playSongIndex = backup.playSongIndex;
    session.playSongTime = { ...createDefaultPlaySongTime(), ...backup.playSongTime };
    session.updatedAt = backup.updatedAt;
    legacy.playSongTime = { ...session.playSongTime };
  }

  // A refresh restores where the listener left off only while that state is
  // fresh. An expired snapshot keeps the song row and queue, but drops the old
  // position so the next explicit play starts cleanly from the beginning.
  if (session.updatedAt > 0 && Date.now() - session.updatedAt > PLAYBACK_STATE_TTL_MS) {
    const freshTime = createDefaultPlaySongTime();
    session.playSongTime = { ...freshTime };
    legacy.playSongTime = { ...freshTime };
    session.updatedAt = Date.now();
    writeSnapshotBackup(session);
  }

  function saveSession(songId: number | null, playSongIndex: number, time: PlaySongTime) {
    persistedStore.$patch(() => {
      legacy.playSongIndex = playSongIndex;
      legacy.playSongTime = { ...time };
      session.version = 1;
      session.revision++;
      session.songId = songId;
      session.playSongIndex = playSongIndex;
      session.playSongTime = { ...time };
      session.updatedAt = Date.now();
    });
    writeSnapshotBackup(session);
  }

  function clearSessionTime() {
    persistedStore.$patch(() => {
      session.revision++;
      session.playSongTime = createDefaultPlaySongTime();
      session.updatedAt = Date.now();
    });
    writeSnapshotBackup(session);
  }

  return { session, saveSession, clearSessionTime };
});

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useMusicPlaybackResumeStore, import.meta.hot));
}

export default useMusicPlaybackResumeStore;
