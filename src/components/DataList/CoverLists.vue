<template>
  <div class="coverlists">
    <Transition mode="out-in">
      <n-grid
        x-gap="20"
        y-gap="26"
        responsive="screen"
        :cols="columns"
        :collapsed="gridCollapsed"
        :collapsed-rows="gridCollapsedRows"
        v-if="listData[0]"
        key="data"
      >
        <n-gi
          class="item"
          v-for="item in listData"
          :key="item.id"
          role="link"
          tabindex="0"
          :data-navigation-identity="`${listType}:${item.id}`"
          @click="toLink(item.id, $event)"
          @keydown.enter="toLink(item.id, $event)"
          @contextmenu="openRightMenu($event, item)"
        >
          <div class="cover" data-navigation-cover>
            <n-image
              lazy
              :img-props="{ alt: '' }"
              class="coverImg"
              preview-disabled
              :src="getCoverUrl(item.cover, 300)"
              fallback-src="/images/pic/default.png"
            >
              <template #placeholder>
                <div class="cover-loading">
                  <n-spin size="small" />
                </div>
              </template>
            </n-image>
            <img
              class="shadow"
              aria-hidden="true"
              alt=""
              loading="lazy"
              decoding="async"
              :src="getCoverUrl(item.cover, 300)"
              @error="hideBrokenShadow"
            />
            <n-icon
              v-button
              class="play"
              size="40"
              :aria-label="t('general.name.play')"
              :component="PlayArrowRound"
              @click="onPlayIconClick(item, $event)"
            />
            <div class="description" v-if="listType != 'topList'">
              <div class="num" v-if="listType == 'playlist'">
                <n-icon>
                  <Headset theme="filled" />
                </n-icon>
                <span class="des">{{ item.playCount }}</span>
              </div>
              <div class="num" v-else>
                <span class="des">{{ item.time }}</span>
              </div>
            </div>
          </div>
          <div class="title">
            <span class="name text-hidden" data-navigation-title>{{ item.name }}</span>
            <span v-if="listType == 'playlist' && item.artist" class="by">
              By {{ item.artist.nickname }}
            </span>
            <span v-else-if="listType == 'topList' && item.update" class="by">
              {{ item.update }}
            </span>
            <AllArtists v-else class="text-hidden" :artistsData="item.artist" />
          </div>
        </n-gi>
      </n-grid>
      <n-empty v-else-if="loading === false" key="empty" class="empty" />
      <n-grid
        v-else
        key="loading"
        class="loading"
        x-gap="20"
        y-gap="26"
        :cols="columns"
        responsive="screen"
        :collapsed="gridCollapsed"
        :collapsed-rows="gridCollapsedRows"
      >
        <n-gi class="item" v-for="n in loadingNum" :key="n">
          <n-skeleton class="pic" :sharp="false" />
          <n-skeleton text :repeat="1" />
          <n-skeleton text style="width: 60%" />
        </n-gi>
      </n-grid>
    </Transition>
    <!-- 右键菜单 -->
    <n-dropdown
      style="--n-font-size: 14px; --n-border-radius: var(--radius-sm)"
      placement="bottom-start"
      trigger="manual"
      size="large"
      :x="rightMenuX"
      :y="rightMenuY"
      :options="rightMenuOptions"
      :show="rightMenuShow"
      :on-clickoutside="onClickoutside"
      @select="rightMenuShow = false"
    />
    <!-- 更新歌单弹窗 -->
    <PlaylistUpdate ref="playlistUpdateRef" />
  </div>
</template>

<script setup>
import { NIcon } from "naive-ui";
import { Headset, LinkTwo, Like, Unlike, Editor, DeleteFour } from "@icon-park/vue-next";
import { PlayArrowRound } from "@vicons/material";
import { useI18n } from "vue-i18n";
import { delPlayList, likePlaylist } from "@/api/playlist";
import { getAlbum, likeAlbum } from "@/api/album";
import { musicStore, userStore, settingStore } from "@/store";
import { useRouter } from "vue-router";
import AllArtists from "./AllArtists.vue";
import PlaylistUpdate from "@/components/DataModal/PlaylistUpdate.vue";
import getCoverUrl from "@/utils/ncm/getCoverUrl";
import { transformSongData } from "@/utils/ncm/transformSongData";
import { useLayerNavigation } from "@/utils/navigation";
import { usePlayAllSong } from "@/composables/usePlayAllSong";
import { vButton } from "@/utils/ui/buttonRole";

// 悬停时的模糊光晕只是装饰层，用裸 <img> 而不是第二个 n-image：
// 同一 URL 走浏览器缓存，省下的是每格多一份 n-image 组件实例与 DOM。
const hideBrokenShadow = (e) => {
  if (e.target instanceof HTMLElement) e.target.style.display = "none";
};

const { t } = useI18n();
const router = useRouter();
const navigation = useLayerNavigation();
const music = musicStore();
const user = userStore();
const setting = settingStore();
const { playAllSong } = usePlayAllSong();
const playingAlbumId = ref(null);
const props = defineProps({
  // 列表数据
  listData: {
    type: Array,
    default: [],
  },
  // 列表类型
  listType: {
    type: String,
    default: "playlist",
  },
  // 自定义列数
  columns: {
    type: String,
    default: "2 s:3 m:4 l:5",
  },
  // 折叠栅格
  gridCollapsed: {
    type: Boolean,
    default: false,
  },
  // 折叠后行数
  gridCollapsedRows: {
    type: Number,
    default: 2,
  },
  // 加载占位数量
  loadingNum: {
    type: Number,
    default: 30,
  },
  // 加载状态（null=旧行为，false=加载完成可显示空状态）
  loading: {
    type: Boolean,
    default: null,
  },
});
const playlistUpdateRef = ref(null);

// 图标渲染
const renderIcon = (icon) => {
  return () => {
    return h(
      NIcon,
      { style: { transform: "translateX(2px)" } },
      {
        default: () => icon,
      },
    );
  };
};

// 右键菜单数据
const rightMenuX = ref(0);
const rightMenuY = ref(0);
const rightMenuShow = ref(false);
const rightMenuOptions = ref(null);

// 打开右键菜单
const openRightMenu = (e, data) => {
  e.preventDefault();
  rightMenuShow.value = false;
  nextTick().then(() => {
    rightMenuOptions.value = [
      {
        key: "update",
        label: t("menu.update"),
        show: router.currentRoute.value.name === "user-playlists" ? true : false,
        props: {
          onClick: () => {
            playlistUpdateRef.value.openUpdateModal(data);
          },
        },
        icon: renderIcon(h(Editor)),
      },
      {
        key: "del",
        label: t("menu.del"),
        show: router.currentRoute.value.name === "user-playlists" ? true : false,
        props: {
          onClick: () => {
            toDelPlayList(data);
          },
        },
        icon: renderIcon(h(DeleteFour)),
      },
      {
        key: "likePlaylist",
        label: isLikeOrDislike(data.id)
          ? t("menu.collection", { name: t("general.name.playlist") })
          : t("menu.cancelCollection", { name: t("general.name.playlist") }),
        show:
          user.userLogin &&
          user.getUserPlayLists.has &&
          props.listType === "playlist" &&
          router.currentRoute.value.name !== "user-playlists"
            ? true
            : false,
        props: {
          onClick: () => {
            toChangeLike(data.id);
          },
        },
        icon: renderIcon(h(isLikeOrDislike(data.id) ? Like : Unlike)),
      },
      {
        key: "likeAlbum",
        label: isLikeOrDislike(data.id)
          ? t("menu.collection", { name: t("general.name.album") })
          : t("menu.cancelCollection", { name: t("general.name.album") }),
        show:
          user.userLogin && user.getUserAlbumLists.has && props.listType === "album" ? true : false,
        props: {
          onClick: () => {
            toChangeLike(data.id);
          },
        },
        icon: renderIcon(h(isLikeOrDislike(data.id) ? Like : Unlike)),
      },
      {
        key: "copy",
        label: t("menu.copy", {
          name:
            props.listType === "playlist" ? t("general.name.playlist") : t("general.name.album"),
          other: t("general.name.link"),
        }),
        props: {
          onClick: () => {
            if (navigator.clipboard) {
              try {
                navigator.clipboard.writeText(
                  `https://music.163.com/#/${
                    props.listType === "playlist" ? "playlist" : "album"
                  }?id=${data.id}`,
                );
                $message.success(t("general.message.copySuccess"));
              } catch (err) {
                console.error(t("general.message.copyFailure"), err);
                $message.error(t("general.message.copyFailure"));
              }
            } else {
              $message.error(t("general.message.notSupported"));
            }
          },
        },
        icon: renderIcon(h(LinkTwo)),
      },
    ];
    rightMenuShow.value = true;
    rightMenuX.value = e.clientX;
    rightMenuY.value = e.clientY;
  });
};

// 点击右键菜单外部
const onClickoutside = () => {
  rightMenuShow.value = false;
};

// 链接跳转
const toLink = (id, origin) => {
  const source = { origin, kind: "cover", identity: `${props.listType}:${id}` };
  if (props.listType === "playlist" || props.listType === "topList") {
    navigation.openPage(
      {
        path: "/playlist",
        query: {
          id,
          page: 1,
        },
      },
      source,
    );
  } else if (props.listType === "album") {
    navigation.openPage(
      {
        path: "/album",
        query: {
          id,
        },
      },
      source,
    );
  }
};

// 专辑卡片上的播放按钮：直接取专辑曲目并开始播放，不跳详情。
// 其它类型暂时保持原行为（点击冒泡到卡片，进入详情）。
const onPlayIconClick = (item, event) => {
  if (props.listType !== "album") return;
  event.stopPropagation();
  void playAlbum(item);
};

const playAlbum = async (item) => {
  if (playingAlbumId.value !== null) return;
  playingAlbumId.value = item.id;
  try {
    const res = await getAlbum(item.id, { hiddenBar: true });
    if (!res?.songs?.length) {
      $message.error(t("general.message.acquisitionFailed"));
      return;
    }
    const albumCover = res.album?.picUrl;
    const songs = transformSongData(res.songs, {
      sourceId: item.id,
      albumTransform: (v) => {
        if (albumCover) v.al.picUrl = albumCover;
        return v.al;
      },
    });
    playAllSong(songs);
  } catch (err) {
    console.error("[coverlists] play album failed", err);
    $message.error(t("general.message.acquisitionFailed"));
  } finally {
    playingAlbumId.value = null;
  }
};

// 删除歌单
const toDelPlayList = (data) => {
  if (data.id === user.getUserPlayLists?.own[0].id) {
    $message.warning(t("menu.unableToDelete"));
    return false;
  }
  $dialog.warning({
    class: "s-dialog",
    title: t("general.dialog.delete"),
    content: t("menu.delQuestion", {
      name: data.name,
    }),
    positiveText: t("general.dialog.delete"),
    negativeText: t("general.dialog.cancel"),
    onPositiveClick: () => {
      delPlayList(data.id).then((res) => {
        if (res.code === 200) {
          $message.success(t("general.message.deleteSuccess"));
          user.setUserPlayLists();
        }
      });
    },
  });
};

// 判断收藏还是取消
const isLikeOrDislike = (id) => {
  const listType = props.listType;
  if (listType === "playlist") {
    return !user.getLikedPlayListIds.has(Number(id));
  }
  if (listType === "album") {
    return !user.getUserAlbumIds.has(Number(id));
  }
  return true;
};

// 收藏/取消收藏
const toChangeLike = async (id) => {
  const listType = props.listType;
  const type = isLikeOrDislike(id) ? 1 : 2;
  const likeFn = listType === "playlist" ? likePlaylist : likeAlbum;
  const likeMsg = listType === "playlist" ? t("general.name.playlist") : t("general.name.album");
  const isThereASpace = setting.language === "zh-CN" ? "" : " ";
  try {
    // 两个接口都是 (id, t)。这里原先写成 likeFn(type, id)，参数反了：
    // 请求发出去的是 id=1|2、t=歌单号，收藏/取消收藏从未真正生效过。
    const res = await likeFn(id, type);
    if (res.code === 200) {
      $message.success(
        `${likeMsg + isThereASpace}${
          type === 1
            ? t("menu.collection", { name: t("general.dialog.success") })
            : t("menu.cancelCollection", { name: t("general.dialog.success") })
        }`,
      );
      if (listType === "playlist") {
        user.setUserPlayLists();
      } else {
        user.setUserAlbumLists();
      }
    } else {
      $message.error(
        `${likeMsg + isThereASpace}${
          type === 1
            ? t("menu.collection", { name: t("general.dialog.failed") })
            : t("menu.cancelCollection", { name: t("general.dialog.failed") })
        }`,
      );
    }
  } catch (err) {
    $message.error(
      `${likeMsg + isThereASpace}${
        type === 1
          ? t("menu.collection", { name: t("general.dialog.failed") })
          : t("menu.cancelCollection", { name: t("general.dialog.failed") })
      }`,
    );
    console.error(
      `${likeMsg + isThereASpace}${
        type === 1
          ? t("menu.collection", { name: t("general.dialog.failed") })
          : t("menu.cancelCollection", { name: t("general.dialog.failed") })
      }`,
      err,
    );
  }
};

onMounted(() => {
  if (router.currentRoute.value.name === "user-playlists" && !music.catList.sub) {
    music.setCatList();
  }
  if (
    user.userLogin &&
    !user.getUserPlayLists.has &&
    !user.getUserPlayLists.isLoading &&
    props.listType === "playlist"
  ) {
    user.setUserPlayLists();
  }
  if (
    user.userLogin &&
    !user.getUserAlbumLists.has &&
    !user.getUserAlbumLists.isLoading &&
    props.listType === "album"
  ) {
    user.setUserAlbumLists();
  }
});
</script>

<style lang="scss" scoped>
.coverlists {
  .v-enter-active,
  .v-leave-active {
    transition: opacity var(--duration-200) var(--ease-in-out);
  }

  .v-enter-from,
  .v-leave-to {
    opacity: 0;
  }
  .item {
    width: 100%;
    height: 100%;
    .cover {
      display: flex;
      align-items: center;
      justify-content: center;
      position: relative;
      border-radius: var(--radius-md);
      cursor: pointer;
      transition:
        transform var(--duration-200) var(--ease-out),
        box-shadow var(--duration-200) var(--ease-out);
      .coverImg {
        border-radius: var(--radius-md);
        width: 100%;
        height: 100%;
        overflow: hidden;
        filter: brightness(1);
        transition: filter var(--duration-200) var(--ease-out);
        z-index: 1;
        :deep(img) {
          width: 100%;
        }
        .cover-loading {
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
          width: 100%;
          aspect-ratio: 1;
          background-color: #0001;
          .n-spin-body {
            position: absolute;
            top: 0;
            height: 100%;
            display: flex;
            align-items: center;
            justify-content: center;
          }
        }
      }
      .shadow {
        opacity: 0;
        position: absolute;
        top: 12px;
        height: 100%;
        width: 100%;
        filter: blur(20px) opacity(0.5);
        transform: scale(0.92, 0.96);
        z-index: 0;
        object-fit: cover;
        aspect-ratio: 1/1;
        transition: opacity var(--duration-200) var(--ease-out);
      }
      .play {
        opacity: 0;
        position: absolute;
        color: #fff;
        padding: 0.5vw;
        background-color: rgb(0 0 0 / 0.06);
        -webkit-backdrop-filter: blur(10px);
        backdrop-filter: blur(10px);
        border-radius: 50%;
        transform: scale(0.8);
        transition:
          transform var(--duration-150) var(--ease-out),
          opacity var(--duration-150) var(--ease-out);
        z-index: 1;
      }
      .description {
        position: absolute;
        right: 0;
        bottom: 0;
        color: #fff;
        background-color: rgb(0 0 0 / 0.18);
        font-size: 12px;
        -webkit-backdrop-filter: blur(4px);
        backdrop-filter: blur(4px);
        padding: 6px;
        border-top-left-radius: var(--radius-md);
        border-bottom-right-radius: var(--radius-md);
        transition:
          opacity var(--duration-150) var(--ease-in-out),
          transform var(--duration-150) var(--ease-in-out);
        z-index: 1;
        .num {
          display: flex;
          flex-direction: row;
          align-items: center;
          .n-icon {
            margin-right: 4px;
          }
          .des {
            line-height: normal;
          }
        }
      }
      @media (hover: hover) {
        &:hover {
          transform: translateY(-2px);
          box-shadow: var(--shadow-3);
          .coverImg {
            filter: brightness(0.72);
          }
          .play {
            transform: scale(1);
            opacity: 1;
          }
          .description {
            opacity: 0;
            transform: translateY(4px);
          }
          .shadow {
            opacity: 1;
          }
        }
      }
      &:active {
        transform: translateY(0) scale(0.98);
        transition:
          transform var(--duration-150) var(--ease-out),
          box-shadow var(--duration-150) var(--ease-out);
      }
    }
    .title {
      display: flex;
      flex-direction: column;
      margin-top: 12px;
      .name {
        // font-size: 2vh;
        font-size: 15px;
        -webkit-line-clamp: 2;
        transition: color var(--duration-150) var(--ease-out);
        cursor: pointer;
        @media (hover: hover) {
          &:hover {
            opacity: 1;
            color: var(--main-color);
          }
        }
      }
      .by {
        font-size: 12px;
        opacity: 0.6;
        transition: color var(--duration-150) var(--ease-out);
        cursor: pointer;
        @media (hover: hover) {
          &:hover {
            opacity: 1;
            color: var(--main-color);
          }
        }
      }
      .artists {
        font-size: 12px;
      }
    }
  }
  .loading {
    .pic {
      width: 100%;
      height: auto;
      aspect-ratio: 1;
      border-radius: var(--radius-md) !important;
      margin-bottom: 12px;
    }
  }
  .empty {
    margin: 40px 0;
  }
  @media (max-width: 450px) {
    :deep(.n-grid) {
      gap: 18px 10px;
    }
    .item {
      .title {
        margin-top: 8px;
        .name {
          font-size: 13px;
        }
      }
    }
  }
}
</style>
