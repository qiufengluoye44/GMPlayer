import { getAlbum } from "@/api/album";
import { getAllPlayList, getPlayListDetail } from "@/api/playlist";
import { transformSongData } from "@/utils/ncm/transformSongData";
import { useI18n } from "vue-i18n";
import { usePlayAllSong } from "./usePlayAllSong";

const TRACK_PAGE_SIZE = 1000;

/**
 * Direct "play this cover" actions shared by every album/playlist card surface.
 * They never navigate away from the list the user is browsing.
 */
export function usePlayCollection() {
  const { t } = useI18n();
  const { playAllSong } = usePlayAllSong();
  const busy = new Set<string>();

  const run = async (
    key: string,
    load: () => Promise<{ songs: any[]; sourceId: number } | null>,
  ) => {
    if (busy.has(key)) return false;
    busy.add(key);
    try {
      const collection = await load();
      if (!collection?.songs.length) {
        $message.error(t("general.message.acquisitionFailed"));
        return false;
      }
      playAllSong(transformSongData(collection.songs, { sourceId: collection.sourceId }));
      return true;
    } catch (err) {
      console.error(`[play-collection] ${key} failed`, err);
      $message.error(t("general.message.acquisitionFailed"));
      return false;
    } finally {
      busy.delete(key);
    }
  };

  const playAlbumById = (id: number) =>
    run(`album:${id}`, async () => {
      const res = await getAlbum(id, { hiddenBar: true });
      const cover = res?.album?.picUrl;
      return {
        sourceId: id,
        songs: (res?.songs ?? []).map((song: any) => {
          if (cover && song.al) song.al.picUrl = cover;
          return song;
        }),
      };
    });

  const playPlaylistById = (id: number) =>
    run(`playlist:${id}`, async () => {
      const res = await getPlayListDetail(id);
      const playlist = res?.playlist;
      const total = Number(playlist?.trackCount ?? 0);
      const songs: any[] = [];
      if (total > 0) {
        for (let offset = 0; offset < total; offset += TRACK_PAGE_SIZE) {
          const page = await getAllPlayList(id, Math.min(TRACK_PAGE_SIZE, total - offset), offset);
          const rows = page?.songs ?? [];
          if (!rows.length) break;
          songs.push(...rows);
          if (rows.length < TRACK_PAGE_SIZE) break;
        }
      }
      return { sourceId: id, songs: songs.length ? songs : (playlist?.tracks ?? []) };
    });

  return { playAlbumById, playPlaylistById };
}
