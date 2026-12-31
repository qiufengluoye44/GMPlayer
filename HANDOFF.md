# GMPlayer 任务交接（2026-12-31）

## 本轮进度（2026-12-31 第二轮，Web 第一版已完成）

本节记录本轮已落地的改动、验证结果和边界，下一轮直接从这里接。**初始代码改动已推送到 `qiufengluoye44/GMPlayer` 的 `master`（提交 `b41849a2`，未改写上游历史）；Vercel 部署配置、SSH 多账号和随后的交接文档更新见第 9 节及后续提交。**

### 1. 后台播放进度不同步 / 回前台“追赶”

- 根因：`src/components/Player/BouncingSlider.vue` 把所有外部 value 跳变 >1.5s 都当成 seek 做 0.3s tween；后台计时器挂起、回前台 store 跳变直接触发这个补间。
- 修复：外部时钟跳变直接 `progressMv.set(p)`，不再补间；只有用户点击进度条自身产生的 seek 保留点击动画（反馈容差 0.5s）。`PlayerFunctions.ts` 新增 `cancelPendingPlaybackPresentation()`，在 `visibilitychange` 可见、`setPageVisible(true)`、`stopTimeUpdate` 时清掉待展示状态并重置 `lastPlaybackPresentationAt`，随后立即 `checkAudioTime` 校准。
- 验证：测试歌《题云上快哉风》（搜索结果第一条，铁痕电台-MSR / Salty Salt，约 2:47）。暂停 JS 6 秒 / 外部把 store 设到 120s 后，thumb 第一帧直接到目标 `scaleX(0.71599)`（目标 120/167.6），无 0.3s 补间；后台标签切换也测过。**2026-12-31 后续按 Operator 要求，点击进度条也取消了补间，直接跳转**（见下方第 7 节）；脚本：`.cache/verify-progress.mjs`、`.cache/external-snap.mjs`、`.cache/final-check.mjs`。

### 2. 音量默认 100%、取消隐藏增益、标准化默认关闭

- `src/store/musicTypes.ts`：`playVolume` 默认 `0.7 → 1`。
- `src/store/settingData.ts`：`autoMixVolumeNorm` 默认 `false`；当前 `settingsRevision: 5` 的一次性迁移：v2 强制 `autoMixVolumeNorm=false`；v3 强制 `themeType="blue"`；v4 把明暗模式重置为 `themeMode="system"`；v5 再次强制 `themeType="blue"` 并清空 `themeData`（外观锁定，仅保留 Apple Music 蓝，详见第 8 节）。迁移后手动的音量标准化选择会保留。
- `src/utils/AudioContext/PlayerFunctions.ts` 的 `setVolume`：只 clamp 到 0..1 后 `sound.setVolume(clamped)`，**删除了** AutoMix `getActiveGainAdjustment()` 乘法。
- `src/utils/AudioContext/AutoMix/TransitionStateMachine.ts`：`_settingsVolumeNorm` 默认 `false`；提交后不再把 `gainNode.gain` 持久改成 `userVolume * _activeGainAdjustment`，提交时 `_activeGainAdjustment=1`。交叉淡入本身的过渡增益仍保留。
- `src-tauri/crates/audio-backend/src/types.rs`：`AutoMixConfig::default().volume_norm = false`（**本轮环境无 Rust 工具链，未编译未实测**）。
- Web `NativeSound` 是 `GainNode.gain = 0..1` + `audio.volume=1`，滑条 100% 即输出上限 100%，没有后续额外增益。验证结果：默认 `{themeType:"blue", norm:false, revision:3, playVolume:1}`；旧存档迁移一次成功；用户手动开启后重载仍为 true。

### 3. 新音量控件 + 播放页百分比

- 新增 `src/components/Player/VolumeControl.vue`：底部播放器只显示一个音量图标，点击弹 `n-popover`；面板横排为“音量图标（可点静音）→ 百分比 → 滑条”。滑条是 6px 实心蓝色胶囊（`#0a84ff`）、rail/fill 圆角 999px、隐藏圆点 handle、无 tooltip。
- `Player/index.vue` 用 `<VolumeControl />` 替换旧内联音量 slider 与 `volumeMute`。
- `PlayerCover.vue`、`PlayerRecord.vue`、`BigPlayer/MobileControls.vue`、`BigPlayer/ImmersiveDock.vue`：播放页音量条下显示 `{{ volumePercent }}%`（默认 100%，随 store 更新）。
- 验证：底部弹层 icon x 左、百分比居中、滑条在右；滑条点击后 store 与文本同步（55% 测试通过）；大播放器桌面/移动端截图均显示 100%。截图：`.cache/screenshots/after6-volume-popover-100.png`、`after6-bigplayer-volume-percent.png`、`after6-mobile-bigplayer-volume-percent.png`、`final2-volume-popover-1100.png`。

### 4. 底部播放器 Apple Music 风格改造（最新状态）

- `src/components/Player/index.vue` 模板重构：桌面端左侧 transport 组（播放模式、上一首、播放/暂停、下一首）→ 中间 `.now-playing`（封面 + 标题/歌手 + 底部进度层）→ 右侧 `.menu`（喜欢、添加、队列、一起听、新 `VolumeControl`）；移动端保留左侧歌曲信息、右侧控制按钮、顶部/底部可直接拖动的进度条。桌面 pill 高 64px/圆角 32px，移动端 62px/圆角 16px。
- 进度条：常态 4px 胶囊（rail/fill 999px），位于文字区域底部；左端只比标题列（x=511）多 3px（`desktop-progress-layer` inset-left 47px → rail x=508），**只有鼠标悬浮/聚焦底部进度条本身**才触发悬浮层：显示 elapsed/duration（`.time-elapsed`/`.time-duration`，时间文字 x=511 与标题对齐）、6px 胶囊滑条从原底边向上生长（底边同为 878px）；标题 `.name` 做 `blur(6px) + opacity .45`；悬浮层 `.desktop-progress-layer::before` 现在只用 `color-mix(var(--apple-text) 5%, transparent)` 的极淡提亮 + 横向/纵向 mask 渐隐四边，**不再对 ::before 使用 backdrop-filter**（嵌套在播放器自身毛玻璃内会让 Chromium 把中间压暗，实测去掉后中间区域亮度 67.6、无悬浮层 61.4，暗块消失），**没有边框、没有可见圆角底板**；悬浮效果只作用于进度条所在的局部区域，整条播放器 pill 的背景（含模糊度）在所有状态保持不变，悬浮时绝不切换整条背景。常态与悬浮进度条 rect 实测一致：x=508、w=695。无圆点、无 tooltip（`MiniPlayerProgress` 新增 `showTooltip` prop）。
- 封面悬浮：`.pic::after` 压暗 40% + `.artwork-expand` 显示 `OpenInFullRound` 全屏图标；点击仍进大播放器。**缩放改为只在固定 40px 圆角框内放大 `img:first-child`（scale 1.12，容器 `overflow:hidden` + `clip-path`），不再缩放整个 `.pic`，因此不会被左侧控制按钮边界裁切。**（这是 Operator 最后确认要修的“边界 bug”）。移动端保留 5px 高边缘进度条，直接可拖动（rail 4px，圆角 999px）。
- 验证（`.cache/bar-test2.mjs`）：normal/hover 进度条 rect 相同、rail/fill 圆角 999px、dot opacity 0；hover 标题区域不触发、hover 进度条才触发；hover 封面无 blur、overlay 1、icon 可见、点击 `big=true`；1055px 宽度下音量/喜欢自动隐藏；移动端 414x62，edge rail 4px 圆角 999px。截图：`.cache/screenshots/final2-bar-hover-progress.png`、`hover-progress-zoom.png`、`final2-bar-hover-artwork.png`、`hover-artwork-zoom2.png`。
- 已知待验收：进度条底边对齐、左端 3px 小探出与局部悬浮淡提亮已按 Operator 最新反馈调整并构建截图（正常/悬浮底边均为 878px，整条 pill 背景保持不变，无嵌套 backdrop-filter 暗块）；仍以 Operator 实际查看为准。可调项：`Player/index.vue` 的 `/* Apple Music Web floating player pill. */` 内 `desktop-progress-layer::before` 的 hover 底色。

### 5. 全局 Apple Music Web 视觉第一版

- 新增 `src/style/apple-music.scss` 并在 `main.ts` 最后 import：蓝色 `#0a84ff/#0071e3`、深色 `#1c1c1e/#2c2c2e`、浅色白底、统一圆角/字体/按钮/卡片/tabs/列表 tokens。
- `Provider/index.vue`、`Provider/interfaceTheme.ts`、`Provider/themeColor.json`：默认主题色改 blue、Apple Music 调色板；`settingData` 迁移一次旧红色主题。
- `Sidebar/index.vue`、`SidebarItem.vue`、`App.vue`、`Nav/index.vue`：GMPlayer 品牌音符 mark + 字标、搜索框、Apple 式导航 pill/蓝色图标；宽度 256/折叠 72；移动顶栏品牌。
- `views/Home/HomeView.vue` 完全重写：保留 Banner、日推/FM/雷达/喜欢、热门歌曲、发现链接与数据加载；布局改为 Apple Music 分区 + 横向专辑/歌单/艺人卡片。
- 共享覆盖：DataLists 行样式（干净行、hover、当前播放蓝字）、CoverLists 5 列卡片、ArtistLists、UserLists/VideoLists、LocalGroupGrid、专辑页曲目编号列表、详情页英雄区、Settings、Login、搜索/发现/本地页头部/tabs、Profile。
- **重要**：详情页全局选择器已全部限定到 `.app-body .main ...`，避免误伤底部播放器的 `.song` 等元素。改样式时注意播放器 DOM 不在 `.main` 内。
- 验证：默认主题/缩放/窄屏/英文（`language=en` 后 reload）已截图；截图在 `.cache/screenshots/`；尚未覆盖登录态页面、真实数据弹层和部分次要页面（见下）。

### 6. 歌词/大播放器顶部小横条

- `src/components/Player/BigPlayer/DesktopPlayerLayout.vue`：手柄不再依赖 `stage.top - gap` 的旧测量；固定到顶部安全区：`y = safeTop + clamp(44..56px, 5% 视口高)`，x 仍居中于封面列。增加 ResizeObserver（`.cover-stage/.player-cover-container/.record-stage/.record/.desktop-comment-panel`）、window resize、大播放器打开后 680ms 重测和 `playState` 变化重测；设置 CSS 变量 `--close-handle-gap`、`--close-handle-safe-top`。
- `PlayerCover.vue`/`PlayerRecord.vue`：顶部 padding 预留 `--close-handle-safe-top + gap + 1.25rem`；`--cover-size` 用 `100dvh` fallback，短屏自动缩封面；`BigPlayer/index.vue` 的 `.bplayer` 高度 `100dvh`。
- 矩阵验证（`.cache/handle-matrix.mjs`）：1440x900 handle center 45px（gap 31.9/43.3），1003x1227 center 56px，1366x768 center 44px，1280x600 center 44px，900x1200 center 56px，430x900 移动端 center 20px（原移动手柄）。注意：最后 Operator 要求“按 Lyricify 位置再往下一点”，固定 y 公式是最终版本。

### 7. 艺人页专辑卡片、排行榜播放按钮与底部进度点击（2026-12-31 追加）

- **标题被放大的根因**：`src/style/apple-music.scss` 里详情页 hero 的通用规则 `.app-body .main :is(.album, .playlist, .artist, .song) .title .name` 命中了艺人页“专辑”Tab 下的 CoverLists 卡片，把 15px 的专辑名变成 48px（2560 CSS 宽时），卡片遮罩与行高也被带歪。已把 `.title` / `.title .detail-kind` / `.title .name` / `.title .creator` 这组规则限定为 `.left .title`，只作用于详情 hero，不影响卡片。
- **艺人页专辑图片大小**：`src/views/Artist/albums.vue` 给 CoverLists 传 `columns="2 s:3 m:4 l:5 xl:7 xxl:9"`；在 1707 CSS 宽的窗口（Operator 截图的实际视口）下 7 列、封面约 190px（此前 5 列、约 270px；2560 CSS 宽时 445px）。实测 `.coverlists` 网格为 7 列，封面 190×190，专辑名 15px/500，艺人行 12px。
- **专辑卡片播放按钮**：`CoverLists.vue` 的 `.play` 改为 `v-button` + `PlayArrowRound`（`@vicons/material` 图标库），CSS（`apple-music.scss`）为 44px 半透明深色圆形、`right/bottom: 10px`，内部 SVG 字号 37px（Material 的 `PlayArrowRound` 字形只占 24px viewBox 约一半，放大字号后实际三角形约 18px，视觉大小接近 Apple Music 参考；之前误把圆形放大到 52px 且额外 `translateX(2px)`，叠加图标自带的光学右偏导致明显偏移，已移除手动位移与 stroke 加粗）。悬浮时 `transform: none`，按钮位置/尺寸不随悬浮变化（实测 base 与 hover 均为同一 rect 44×44）。图标来自 `@vicons/material` 图标库。点击播放按钮不再跳转专辑详情：`onPlayIconClick` 阻止冒泡，`playAlbum()` 调 `getAlbum(id, { hiddenBar: true })`，用 `transformSongData` 转换后经 `usePlayAllSong().playAllSong(songs)` 直接开始播放；实测点击后 URL 仍为 `/artist/albums?...`，`playState=true`，当前曲目 `Symphony`，队列为该专辑 2 首曲目。其它 listType 保持原行为。
- **封面悬浮不缩放**：删除了 `CoverLists.vue` scoped 中 `.cover:hover .coverImg :deep(img) { transform: scale(1.08) }` 和 `apple-music.scss` 中 `scale(1.02) !important` 覆盖；hover 只保留压暗 `brightness(.86)` 与按钮出现。实测 hover 时 `img transform = none`、`cover transform = none`。
- **歌曲排行播放按钮**：`src/views/Artist/songs.vue` 的 `.rank-play` 从 `PlayArrowRound`（实测 13.3px）改为 `PlayCircleFilledRound`（`@vicons/material`，28px），排行行第三列由 24px 调为 32px，透明度 1。实测图标 28×28。
- **底部进度点击精确且无平滑动画**：
  - `MiniPlayerProgress.vue` 给 `vue-slider` 加 `:duration="0"`（该组件默认会给 process 加 0.5s 的 width/left transition；buffered 段自己的 0.5s 过渡由分段样式保留）。实测点击 20%/50%/80% 位置后 60ms：store 比例 `0.2004 / 0.5002 / 0.8003`，视觉填充比例同为 `0.2004 / 0.5002 / 0.8003`，`transitionDuration=0s`；点击位置与播放位置精确对应。
  - `BouncingSlider.vue` 删除了点击 seek 的 `animateProgressTo`、`SEEK_EASING/DURATION` 与 `seekAnimControl`，点击直接 `progressMv.set(relPos)`；实测大播放器进度条暂停时点击 25%/70%，45ms 后 thumb 为 `scaleX(0.248889)` / `scaleX(0.7)`，350ms 后保持不变（没有 0.3s tween）。
  - 相关脚本：`.cache/artist-verify.mjs`、`.cache/rank-verify.mjs`、`.cache/seek-verify2.mjs`、`.cache/bigplayer-seek-verify.mjs`；截图：`.cache/screenshots/artist/artist-albums-hover-after.png`、`artist-play-hover-zoom.png`、`artist-songs-after.png`。
- 追加验证：`pnpm build` 通过；`oxfmt --check` 6 个改动文件通过；`pnpm lint` 0 errors / 3 个既有 warning；`test:audio-ui` 19 pass、`test:audio-lifecycle` 39 pass。

### 8. 侧边栏 / 模糊顶栏 / 主题模式 / 全局边距 / 悬浮按钮 / 外观锁定（2026-12-31 追加）

- **侧边栏统一**：`Sidebar/index.vue` 新增 `--sidebar-gutter: 12px`、`--sidebar-control-radius: 10px`；头部/导航/底部统一 12px 水平内缩，搜索框高度 36px、圆角 10px；`SidebarItem`、`SidebarPlaylistItem`、未登录账号按钮和折叠按钮均 10px 圆角（账号按钮不再是 999px 胶囊），底部项间距统一为 2px、账号按钮 `margin-top: 0`。实测搜索/导航/历史/设置/账号/折叠按钮的左缘都在 12px，圆角全部 10px，搜索/导航/账号高度 36px。
- **顶部模糊顶栏**：`apple-music.scss` 的 `.app-body .app-nav-overlay` 增加 72% 背景色 + `backdrop-filter: blur(24px) saturate(180%)` + 1px 底部分隔线，左右 padding 与内容 gutter 相同；前进/后退、搜索、主题按钮自身保持透明，整条为 Apple 风格玻璃顶栏。实测顶栏 rect x=256 w=1184 h=56，背景 alpha=0.72，blur(24px) saturate(1.8)。
- **明暗模式三态**：`Nav/index.vue` 右上角改为 `n-popover` 菜单，提供“跟随系统 / 浅色模式 / 深色模式”三态（图标来自 `@vicons/material`：`BrightnessAutoRound` / `LightModeRound` / `DarkModeRound`），不再是单个按钮直接切 light/dark。`settingData` 默认 `themeMode: "system"`、`themeAuto: true`；rev4 迁移把旧 payload 的明暗模式一次性重置为跟随系统；之后三态选择可持久化并响应 `prefers-color-scheme` 变化。设置页“明暗模式”选项也改为系统置顶；中文文案“跟随系统”。实测默认 system、切浅色后 reload 保持 light、切回 system 后 OS 切 light/dark 时 `data-theme` 跟随；rev3 → rev4 迁移后恢复 system。
- **主题切换动画原点**：`chooseThemeMode` 在做深浅色切换前，把 `--theme-transition-x/y` 设为顶栏主题按钮的几何中心并标记 `themeTransitionOrigin=custom`，圆形 reveal 从按钮位置开始（实测 x=1392.33/y=27.5 与按钮中心一致）。主题按钮移除了 `transform` 过渡与 `:active scale(0.95)`，悬浮/按下均无缩放（实测 transform 恒为 none）。
- **全局右边距**：根因是 Apple 样式把 `.app-body .main` 的左右 padding 设为 0，多个页面根节点只写了上下 padding。现在 `.app-body .main`（含 `.settings-main`）统一为 `padding: 60px clamp(16px, 2.2vw, 32px) 116px/96px !important`；详情页 `.album/.playlist/.artist/.song` 只保留上下 padding，左右由 main 统一提供；本地详情页 `.local-song .stage` / `.local-playlist` 的横向 padding 归零避免双倍。实测 1707 宽度下 15 个路由（home、discover×2、search×2、artist albums/songs、new-album、history、settings、local、song、comment、login、404）main 左右都是 32px，内容根 rect 在 x=288..1675，无横向溢出（首页横向 feed scroller 的卡片越出属于设计内的横向滚动）。1440/1707 的顶栏 padding 与内容 gutter 对齐。
- **底部控制栏悬停统一**：`.play-state` 改为 34px 圆形按钮，`background-color` 150ms 过渡，hover 只显示 `var(--apple-hover)` 圆形遮罩（不再 `scale(1.06)`），active `scale(0.95)`；底部栏所有按钮（play-mode、prev、play/pause、next、like、add、queue、listen-together、volume）实测 hover 背景均为 `rgba(255,255,255,0.07)`、过渡 0.15s、无位移。`.listen-together-status` 需用 `:deep()` 才能穿透子组件 scoped 样式；未加入房间时为 34px 圆形，悬浮同样显示圆形遮罩。
- **艺人页专辑卡片**：网格列改为 `2 s:3 m:4 l:5 xl:7 xxl:9`（1707 宽 7 列、封面约 181px，无横向溢出）；根因修复：hero 规则 `.title .name` 限定到 `.left .title`，卡片标题恢复 15px、艺人 12px。封面 hover 不缩放（`transform: none`，仅 brightness .86）；播放按钮为 44px 圆形、37px 字号（Material 字形视觉约 18px）、位置/尺寸 hover 不变（base 与 hover 为同一 44x44 rect），从图标库取 `PlayArrowRound`；点击播放按钮阻止冒泡，拉取专辑并 `playAllSong` 直接播放（实测停留在 `/artist/albums`，播放 `Symphony`、队列为该专辑 2 首）。排行榜 `.rank-play` 使用 `PlayCircleFilledRound` 28px（原 13.3px），行第三列 32px。
- **底部进度点击**：`MiniPlayerProgress` 的 vue-slider `:duration="0"`，点击 20%/50%/80% 位置后 60ms 内 store 比例与视觉填充比例同为 `0.2004/0.5002/0.8003`（无缓动）；`BouncingSlider` 删除点击 tween，大播放器进度条点击 25%/70% 后 45ms 内 thumb 直接到 `0.2489/0.7`（不再 0.3s 补间）。
- **全屏播放器文字异常增亮**：`PlayerCover.vue`/`PlayerRecord.vue` 的 `.controls` 由 `mix-blend-mode: plus-lighter` 改为 normal，`.song-info .text`、`.time-text`、`.volume-percent` 也改 normal；`plus-lighter` 只保留在 n-icon/svg/path、action-row、button-icon、bouncing-slider 等图标/滑条上。原因：浅色封面背景上 plus-lighter 把 `rgb(239,239,239)` 文字加到过曝纯白，看起来像异常发亮。复现歌曲《协议流》（零号委托OST 上）验证文字混合 normal、标题色 rgb(239,239,239)，背景为亮黄色时不再被加亮到纯白。
- **主题色锁定为 Apple Music 蓝**：`SettingsWorkspace.vue` 的主题色网格中仅 `blue` 可选，其余 9 个预设和“自定义主题”全部 `disabled` + `locked` 样式（透明度 0.42、灰度、右上角锁图标、title 提示“已锁定，仅保留 Apple Music 蓝”）；移除“恢复默认”按钮；`changeThemeColor`/`setThemeCustom` 只允许 blue。`Provider/index.vue` 的 `changeThemeColor` 无条件锁定 blue（store 被改成 red 或 custom 都会被拉回，实测 themeType=blue、label=blue、primary=#0a84ff）；`settingData` rev5 迁移旧 themeType/themeData 到 blue。设置页主题色说明文案已改为锁定提示；校验了 11 个卡片（1 可点 + 10 锁定）并截图。
- **Vercel**：`vercel.json` 的 SPA rewrite 由 `/:path` 改为先 API 代理/透传、最后 `/(.*) -> /index.html`，避免 `/search/songs` 这类多级路由直达时 404，同时保留 `/api/ncm`、`/api/la`、`/api/unm` 与 `/api/audio-proxy`。部署配置已明确 `framework=vite`、`outputDirectory=dist`、`installCommand=pnpm install --frozen-lockfile`、`buildCommand=pnpm build`；仓库已提交三份预编译 WASM（`src-tauri/crates/*/pkg`），Vercel 构建不再依赖 Rust/wasm-pack。详见第 9 节。

### 9. GitHub 推送与 SSH 多账号配置 / Vercel 部署可行性（2026-12-31）

- **推送结果**：已通过 SSH 推送到 `qiufengluoye44/GMPlayer` 的 `master`，初始代码提交 `b41849a276dca519638b71e5d2ae859f757ddc41`（作者 `qiufengluoye44 <grovecxk@outlook.com>`）；本地 `master` 的 upstream 设为 `operator/master`。`origin` 仍是上游 `https://github.com/Burial0268/GMPlayer.git`，不要向它推送。
- **SSH 多账号（均已实测）**：
  - `~/.ssh/config` 有两个 Host 别名：`github.com-qiufeng44` → `id_ed25519_qiufengluoye44`（目标账号 `qiufengluoye44`），`github.com-qiufeng` → `id_ed25519_qiufengluoyes`（主账号 `Qiufengluoyes`）。`ssh -T git@github.com-qiufeng44` 返回 `Hi qiufengluoye44!`，`ssh -T git@github.com-qiufeng` 返回 `Hi Qiufengluoyes!`。
  - 本仓库远程 `operator = git@github.com-qiufeng44:qiufengluoye44/GMPlayer.git`。以后其它仓库用主账号时，把远程写成 `git@github.com-qiufeng:Qiufengluoyes/<repo>.git`；同一个仓库无需改全局 git 配置即可切换 SSH 账号。
  - 公钥（目标账号已添加）：`ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIP+fSfSLSEMm3tK9ONsZKxb200tuI1aA/AhRl95QxN4O grovecxk@outlook.com`；主账号已添加：`ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAII3KpLLmaoB8f+299NJD/JezEe/9av1sybrJQGs9sgmj qiufengluoyes@outlook.com`。
  - 踩坑：PowerShell 中 `ssh-keygen -N '""'` 会令两把密钥实际带有口令 `""`，导致非交互 SSH 报 `Permission denied (publickey)`；已用 `ssh-keygen -p -f <key> -P '""' -N ''` 去掉口令，公钥未变。`known_hosts` 已写入。
- **Vercel 部署可行性（可部署，尚未实际部署）**：
  - 上游线上站点 `https://music.gbclstudio.cn` 的响应头为 `Server: GMPlayer<HostedOnVercel>`，说明同一项目形态已能在 Vercel 上运行。
  - 当前仓库的 `vercel.json` 已显式配置 `framework=vite`、`outputDirectory=dist`、`installCommand="pnpm install --frozen-lockfile"`、`buildCommand="pnpm build"`；`package.json` 增加 `engines.node="24.x"`（Vercel 当前新项目默认 Node 26，固定到本机已验证的 24.x）。
  - **不再在 Vercel 上编译 Rust/WASM**：三份 `src-tauri/crates/*/pkg` 已被 git 跟踪并随仓库提交，`pnpm install --frozen-lockfile` + `pnpm build` 已在本地验证通过（无 Rust/Cargo/wasm-pack，本机也没有安装它们）。如果以后改动 WASM crate 源码，必须在有 Rust 的环境执行 `pnpm build:wasm` 并提交生成的 `pkg` 产物，否则线上仍使用旧 WASM。
  - `rewrites` 顺序：`/api/ncm/:path*`、`/api/la/:path*`、`/api/unm/:path*` 外部代理 → `/api/(.*)` 透传（显式保证 `/api/audio-proxy` Node Function 可达）→ `/(.*)` 回退 `/index.html`；`vercel.json` 的 rewrite 按顺序匹配，多级前端路由直达不再 404。
  - 构建命令实测：`corepack pnpm install --frozen-lockfile` 退出 0（Lockfile is up to date）；`corepack pnpm build` 成功（约 13s，输出含三份 WASM，`dist` 约 15.3 MB）。Vercel 会在同一仓库根目录运行这两步。
  - `api/audio-proxy.ts` 作为 Node Function 已用 Node 24 直接验证（脚本 `.cache/vercel-audio-proxy-check.mjs`）：缺 url=400、回环地址=400、POST=405；对真实 10,083,885 字节 MP3 的 `Range: bytes=0-65535` 请求返回 206、`audio/mpeg`、65536 字节、`content-range=bytes 0-65535/10083885`。Vercel Functions 的响应体 4.5 MB 限制不适用于 streamed response（[官方限制](https://vercel.com/docs/functions/limitations)）；Hobby 默认/最大时长 300s。
  - 外部 API 可用性已抽查：`https://ncm-api.prod.gbclstudio.cn/search?keywords=test&limit=1` 返回 200，且对 `Origin: https://gmplayer.vercel.app` 返回 `Access-Control-Allow-Origin` 和 `Access-Control-Allow-Credentials: true`；`https://unm-api.prod.gbclstudio.cn/match?id=...` 返回 200。生产 `.env` 已被跟踪，包含 `VITE_MUSIC_API`、`VITE_UNM_API`、站点文案等；Vercel 可在 Project Settings → Environment Variables 覆盖它们，`VITE_*` 为构建时变量，修改后必须 Redeploy。
  - 导入步骤：用目标 GitHub 账号登录 Vercel → Add New Project → 导入 `qiufengluoye44/GMPlayer` → Framework Preset 应为 Vite（配置里已显式指定）→ Node.js Version 选 24.x（package.json 的 engines 也会约束）→ 点击 Deploy。`api/audio-proxy.ts` 位于根 `api/`，会被自动识别为 Node Serverless Function；静态资源与 SPA、API 代理同项目部署。若绑定自定义域名，在 Vercel Domains 绑定即可，必要时更新 `VITE_SITE_URL`。
  - **未执行的部分**：本机没有 Vercel CLI/登录会话（无 `.vercel`、无 `VERCEL_TOKEN`），因此没有实际点击 Deploy 或取得部署日志；Vercel 上的构建/函数运行时仍需首次导入后确认。本地验证脚本和结果只证明配置与代码逻辑可行，不等于线上部署成功。
### 验证记录与工作区

- 构建：`corepack pnpm build` 成功（最近一次约 13s；构建会自动改 `components.d.ts`，不要手改）。
- 测试（均在最后一轮 UI 改动前跑过，全部通过）：`pnpm test:audio-lifecycle` 39、`pnpm test:audio-ui` 19、`pnpm test:automix-curves` 4、`pnpm test:automix-native` 15、`pnpm test:native-sound-attach` 7、`pnpm test:last-backend-session` 9、`pnpm test:navigation` 25。
- 格式：`oxfmt --check` 对改动文件通过（最后一次 `Player/index.vue` 已格式化）；`pnpm lint` 0 errors，3 条既有 warning（backendWorker empty export、creditRoles useless escape、ttmlLanguage unused import，与本次无关）。
- 本轮自启动的预览服务（4173）和 headless Chrome（9223，profile `.cache/chrome-profile`）已在收尾时清理；下一轮需要重新启动 `pnpm preview` 和 CDP 浏览器。
- 已提交并推送到 `operator/master`（初始代码提交 `b41849a2`）。修改文件：`AGENTS.md`、`components.d.ts`、`src-tauri/crates/audio-backend/src/types.rs`、`src/App.vue`、`src/components/DataList/CoverLists.vue`、`src/components/Nav/index.vue`、`src/components/Player/BigPlayer/{DesktopPlayerLayout,ImmersiveDock,MobileControls,index}.vue`、`src/components/Player/{BouncingSlider,MiniPlayerProgress,PlayerCover,PlayerRecord,index}.vue`、`src/components/Provider/{index.vue,interfaceTheme.ts,themeColor.json}`、`src/components/Sidebar/{SidebarItem,index}.vue`、`src/main.ts`、`src/store/{musicTypes,settingData}.ts`、`src/style/global.scss`、`src/utils/AudioContext/AutoMix/TransitionStateMachine.ts`、`src/utils/AudioContext/PlayerFunctions.ts`、`src/views/Home/HomeView.vue`；新增 `HANDOFF.md`、`handoff-assets/`、`src/components/Player/VolumeControl.vue`、`src/style/apple-music.scss`。

### 下一轮可能继续补的点

- 登录态页面（User/DailySongs/云盘等）、评论/视频/下载/真实数据弹层、浅色主题全页面、部分次要页面尚未逐一截图回归。
- Tauri 原生窗口、移动原生端、Rust 未编译未实测；原生默认 `volume_norm` 已改但不保证其它原生端代码无遗留；登录能力、UNM 解灰、AutoMix 实际听感交叉淡入未做真机验证。
- 底部播放器悬浮模糊/封面放大是最后一批改动，已截图通过但操作员尚未最终确认，可继续按反馈细调。
- 继续遵守：仅在 Operator 明确要求时 commit/push，不改历史；只用 `E:\code\GMPlayer`（不要用 `GMPlayer-fork`）；每次改动重新 build + 截图回归。

## 开始前先读

- Operator 已确认正确仓库是 https://github.com/Burial0268/GMPlayer ，本地在 `E:\code\GMPlayer`，分支 `master`，交接时 HEAD 为 `b415d643`（2026-11-26）。
- `E:\code\GMPlayer-fork` 是 Operator 一开始给错的仓库（eraycc 的旧 fork），不要在那里继续开发。它最后提交停在 2025-07-17，功能代码基本来自旧版 GMPlayer。
- 交接时工作区只有本文档和 `AGENTS.md` 的入口改动；`node_modules/`、`dist/` 是已忽略的本地验证产物。不要提交、推送、打标签或改历史，除非 Operator 明确要求。
- 下面两项是本轮 Operator 新提并已确认的需求，**尚未开始实现**。上一段对话里的 YesPlayMusic Cookie / Vercel 适配属于另一个项目，与本任务无关。

## 需求一：按 Apple Music 当前网页标准重置全部界面

### Operator 已确认的范围

- **所有界面全部仿用 Apple Music 当前网页的界面、布局和视觉语言**，不是只修文字/图标偏移，也不是保留 GMPlayer 原布局只换配色。
- **歌词界面例外**：Operator 认为现有歌词界面已经很接近 Apple Music，不需要整页重做；保留原文件风格，只检查并修复上面提到的文字/图标偏移、图层遮挡、进度条同步等同类问题。
- GMPlayer 独有的功能（如 AutoMix、本地音乐、下载、云盘、设置项、移动端等）要保留，只把外观和交互外壳改成 Apple Music Web 的语言，不能为了“像”而删功能。
- 参考是 Apple Music“现在的网页标准”。实现时先打开当前 Apple Music Web 页面、截取代表性桌面/窄屏状态作为对照，再落设计 tokens；不要凭空凭印象画。

### 已记录的歌词页缺陷（检查/小修清单，尚未修复）

**顶部小横条与专辑封面碰撞：**

- Operator 于 2026-12-31 提供两张实机截图。图一是暂停态，顶部拖动柄（居中小横条）与封面之间还有明显间距；图二是播放态，封面顶部上移，直接顶到/侵入小横条所在区域。截图已随交接保存在本仓库：
  - 暂停态：![歌词页暂停态](./handoff-assets/lyrics-handle-paused.webp)
  - 播放态：![歌词页播放态](./handoff-assets/lyrics-handle-playing.webp)
- Operator 的要求：把顶部小横条**固定在较高的位置**，并在播放时保持封面与小横条之间有安全间距；横条位置/间距要**根据设备屏幕分辨率自动调整**，不能在某些屏幕上顶到封面，也不能因播放状态切换而上移贴住。
- 验收：在同一视口、同一首歌下，暂停与播放切换时封面不移动覆盖拖动柄；不同宽高比、桌面/手机、有刘海/安全区、浏览器地址栏收放（`vh`/`dvh`）下，横条固定在顶部安全区域且与封面保持视觉间距；全屏歌词/大播放器和非全屏状态都要检查。实现前先定位实际负责顶部拖动柄和安全区的组件，复现后再改，不要只对这两张截图的像素硬编码。
- 归属：属于歌词界面保留原风格前提下的检查/小修项，**不做歌词页整体重设计**；预计已包含在前面“歌词仅排查小修”和回归的估算内，不额外增加大块工期。后续可与需求二一起优先修掉。

### 代码面规模与初步入口

- `src/` 下共 160 个 `.vue`（`src/views/` 55 个，`src/components/` 101 个），另有全局样式。不是一次局部 CSS patch，但应优先改共享 tokens、Provider/主题和基础组件，让多数页面通过级联变化，避免逐文件堆补丁。
- 路由：`src/router/routes.ts`、`mobileRoute.ts`、`index.ts`。
- 全局外观/主题入口：`src/App.vue`、`src/components/Provider/index.vue`、`src/assets` 及全局样式引用；先盘点 CSS 变量和 Naive UI theme overrides，避免每页写死样式。
- 图标偏移要同时查 SVG 自身 viewBox、按钮 padding、行高、flex 居中和图标尺寸；文字偏移查字体基线、line-height、letter-spacing、transform/zoom、不同语言与滚动条。先做代表性页面审计和截图矩阵，再定 tokens 与共享组件修复。
- 验收需覆盖至少：亮/暗、中文/英文、100%/125%/150% 缩放、1440/1920 桌面、窄屏/手机、长短标题、空态/加载态、弹层和滚动。截图对比要在同一浏览器、缩放和视口下做。
- 不要复制 Apple 商标、受版权保护的图片或字体文件；以系统字体栈、CSS 材质/布局复现和自有/合法素材实现“Apple Music 风格”。歌词界面不纳入全量重构目标，仅做排查和必要的小修。

## 需求二：播放进度条后台时钟与回前台立即校准

### Operator 描述的现象和期望

- 在作者自己部署的网页上测试（不是本地）；正常播放、搜索等可用，但有一些小 bug/不满意点，后续给清单。
- 具体到进度条：切换到别的网页后，进度条似乎会自动加快追到当前的实时播放位置。期望像主流音乐平台一样，后台期间播放位置仍按真实时间推进；切回音乐网页时直接显示当前正在播放的位置，不要看到一段“加速追赶”。
- 交接时尚未在本地复现这条切页现象，也未完成根因确认。现有本地基线只验证了页面可见时的播放进度。

### 当前代码已有什么（不要当成从零实现）

- `src/utils/AudioContext/PlayerFunctions.ts`
  - `startTimeUpdate` 用 `requestAnimationFrame` 驱动，按 `PLAYBACK_PRESENTATION_INTERVAL_MS` 节流写 UI 时间。
  - `startBackgroundMonitor` 已用 `setInterval(..., 1000)` 作为隐藏页回退，调用 AutoMix 监控、`checkAudioTime`、`periodicCheckpoint`。
  - `visibilitychange` 隐藏时 `startBackgroundMonitor`、持久化进度；回可见时 `requestNativeBackendSync()`、`checkAudioTime(sound, musicStore())` 并停止后台 monitor。
  - `scheduleAudioTimePresentation` 用 0ms timeout 合并可见期的音频时间写入。
- 各播放后端的 `position` 来源不同：`sound/NativeSound.ts` 用 `HTMLAudioElement.currentTime`；`sound/NativeRustSound.ts` 从时间轴锚点外推；`sound/BufferedSound.ts` 转发内部 sound 的 position。Web 路径要确认实际使用的是哪一个。
- `src/store/musicPlaybackData.ts` 的 `setPlaySongTime` 同时维护 `playbackCurrentTime`、`currentTime`、`barMoveDistance`，并可能通过 `applyAudioUiDelay` 延迟 UI 时间。
- `src/components/Player/BouncingSlider.vue` 在外部 value 单次跳变超过 1.5 秒时，用 0.3 秒 tween 把进度追到新值；`MiniPlayerProgress.vue` 读取 `barMoveDistance` 并支持拖动/seek。这里可能是回前台“看到追赶”的显示层来源，但必须先复现再定论。
- 现有代码可能已经修过部分问题；先对比作者线上 Demo 与当前 HEAD 的构建版本，别把线上旧版本的现象当成本地 HEAD 的缺陷。

### 复现/验收建议

1. 用当前 HEAD 本地生产构建启动 `pnpm dev` 或 `pnpm preview`，浏览器另开独立测试窗口，不操作用户已有窗口。
2. 选一首免费可播歌曲，记录基线：搜索《山歌好比春江水 多谢了》，打开第一首，点页面“播放”，底部进度会推进；暂停后时间保持。
3. 让音乐播放，记录底部时间与歌词/进度，切到另一标签页或最小化 15–30 秒，再切回。观察切回瞬间是否显示真实音频时间、是否出现 0.3 秒追赶、时间文本/进度条/歌词/迷你条是否一致。
4. 覆盖：后台 10 秒/30 秒/2 分钟、暂停时切后台、后台自动下一首、拖动 seek、AutoMix 开关、不同歌曲时长；有需要再测手机浏览器和 Tauri 原生后端。
5. 修复应让逻辑时钟由音频/后端锚点决定，隐藏时不能依赖会被节流暂停的 rAF 累积；回到前台直接校准到当前真实位置，不用视觉动画伪造追赶。检查可见期平滑更新、后台继续、恢复、seek、暂停/恢复、切换歌曲、多端窗口及持久化不倒退。
6. 估算（按 agent 实际执行时长）：Web 主播放器/迷你播放器的复现、修复和回归约 **1–2 小时**；若同时覆盖 Tauri 原生后端、桌面歌词/任务栏歌词/迷你窗口等全部表面，再加约 2–4 小时。适合先交付 Web 进度条。

## 时间预估（2026-12-31 已更正）

上一版按“人工工作日”的口径给了 20–35 / 60–95 小时，作为 agent 执行估算明显偏保守。下面改为 **agent 连续工作小时**，包含读参考、改代码、构建、浏览器截图比对和回归；不等于人工工时，也不只是敲代码的时间：

| 阶段 | Agent 执行估算 |
|---|---:|
| 需求二：Web 进度条复现、修复、回归 | 1–2 小时 |
| 需求一：Apple Music 参考审计、设计 tokens、代表性页面样张 | 2–3 小时 |
| 需求一：全部界面迁移（歌词仅排查小修） | 6–11 小时 |
| 需求一：亮/暗、语言、缩放、窄屏、弹层和次要界面回归 | 2–4 小时 |
| **合计（Web）** | **11–20 小时** |

若同时要求 Tauri 原生专用窗口和全部设备形态都逐一截图回归，再加约 **2–4 小时**。因此合理预期是 **11–20 个 agent 工作小时**完成第一版全量改造与一轮回归，通常需要 1–2 个长执行时段或 2–3 个晚上分段跑；这不是承诺一次回复内完成，但不再按 60–95 小时的人力排期。AI 批量改文件快，主要时间花在“像不像 Apple Music、各页是否错位、是否破坏原功能”的页面观察和反复校正上。上述估算针对“完整第一版 + 一轮修正”，不含 Operator 后续不断追加的新增功能或逐像素无限打磨。

## 本地验证基线（已做过）

- 使用 `corepack pnpm`，它会按 `packageManager` 使用 pnpm `10.33.0`；全局 pnpm 11 会警告忽略 package.json 的 pnpm 字段。Node `v24.22.1`。
- 安装：`corepack pnpm install --frozen-lockfile` 成功（803 包；有 5 个依赖安装脚本被忽略的警告，不阻塞 Web 构建）。
- 构建：`corepack pnpm build` 成功，约 18 秒，生成 `dist`；Vite 8 / Rolldown，打包了 3 个 WASM。仓库已提交 `src-tauri/crates/*/pkg` 的 WASM 产物，普通 Web 构建不需要 Rust。`dist` 仍保留。
- 预览：`corepack pnpm preview --host 127.0.0.1 --port 4173 --strictPort`。页面标题 GMPlayer，首页真实推荐、搜索接口正常。
- 浏览器实测：搜索《山歌好比春江水 多谢了》，打开歌曲详情点“播放”，底部时间推进（观察到 00:08→00:15→00:22），点暂停后停在 00:22。接口 `/api/ncm/song/url/v1?id=288750&level=exhigh` 返回 200、MP3 320kbps。
- 测试完已关闭自建浏览器窗口与预览进程；不要留后台服务。预览前台进程被 job 结束时其 Vite 子进程可能残留，要按端口确认只终止 `E:\code\GMPlayer` 的 vite preview 进程。
- `api/audio-proxy.ts` 是 Vercel Function；本地只有 `vite dev` 的中间件实现，`vite preview` 对 `/api/audio-proxy` 会回退返回 index.html。普通搜索/播放不依赖它；AutoMix/音频分析相关测试若需要该代理，应使用 `pnpm dev` 或线上。不要为此误判为播放失败。
- 没装 Rust/Cargo/rustup，未构建 Tauri；未测账号登录、云盘、写歌单、评论、UNM 解灰、AutoMix、PWA 离线。上一轮第一次打开本地页时出现“歌曲播放失败”是因为同源 127.0.0.1:4173 的浏览器 localStorage 还留着误测 fork 的旧播放状态；重新选歌后正常，不是 HEAD 已确认的 bug。
- 项目已有大量架构说明在 `AGENTS.md`，先读顶部 Workspace/构建/测试部分和与改动直接相关的章节。遵守：称用户为 Operator；先读源码/接口；先复现再修；不臆造产品行为；不手改生成文件 `auto-imports.d.ts`/`components.d.ts`；用 pnpm；不擅自动 Git 历史。

## 建议顺序

1. 先做需求二：约 1–2 个 agent 小时，可独立验收。
2. 需求一先做参考审计、tokens 和代表性样张，确认视觉方向后批量迁移其余页面；歌词界面保留原风格，只排查小修。
3. 歌词页已记录缺陷（顶部小横条与封面碰撞）纳入首轮小修：先复现并确认播放/暂停是否改变封面容器高度或顶部偏移，再修复为顶部固定安全位置 + 响应式间距；与全界面改造并行验证。
4. 每批页面都做本地构建和关键页面截图回归，再进入下一批；不要等 160 个 Vue 全部写完才第一次看效果。

预估不含等待 Operator 回复、下载/搭建 Tauri 工具链或 Operator 临时插入的新 bug。
