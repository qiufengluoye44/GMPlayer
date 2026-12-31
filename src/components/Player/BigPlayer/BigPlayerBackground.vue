<template>
  <div class="big-player-background">
    <!-- Playback background is locked to the cover-scroll (eplor) style. No
         solid/blur layers are rendered, so an old persisted value can never
         leave a stale overlay on top of the canvas. -->
    <BackgroundRender
      ref="backgroundRender"
      :fps="fps"
      :playing="backgroundPlaying"
      :flowSpeed="flowSpeed"
      :album="albumImageUrl === 'none' ? coverImageUrl : albumImageUrl"
      :renderScale="renderScale"
      :staticMode="staticMode"
      class="overlay"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, useTemplateRef } from "vue";
import { settingStore } from "@/store";
import { subscribeLowFreqVolume } from "@/utils/AudioContext/analysis/lowFreqVolume";
import BackgroundRender from "@/libs/apple-music-like/BackgroundRender.vue";

const props = defineProps<{
  fps: number;
  renderScale: number;
  coverImageUrl: string;
  albumImageUrl: string;
  flowSpeed: number;
  staticMode: boolean;
}>();

const setting = settingStore();

// Low-frequency volume is deliberately kept OUT of the render graph and out of
// reactive state entirely — see `@/utils/AudioContext/analysis/lowFreqVolume` for why.
//
// In short: the producer runs on requestAnimationFrame (so up to 144Hz on a
// high-refresh panel) and the only consumer is amll-core's `setLowFreqVolume`,
// a plain float assignment that the renderer samples from its own rAF loop.
// Binding it as a prop made every analysis frame invalidate the component that
// hosts the WebGL canvas wrapper, queueing vnode work against the renderer's
// own tick — which is what caused the stutter.
//
// Subscribing to the plain signal gives the renderer identical data with zero
// reactivity and zero render-graph work, and propagates a real jump on the very
// next frame with no scheduler hop.
const backgroundRenderRef = useTemplateRef<{
  bgRender?: { setLowFreqVolume?: (v: number) => void; getElement(): HTMLCanvasElement };
}>("backgroundRender");

const STILL_ATTEMPTS = 10;

/**
 * A still of the fluid background, or nothing outside that mode. AMLL's WebGL
 * canvas reads back blank once its frame is composited, so the copy is taken
 * in a frame AMLL has just drawn — it registered its callback a frame earlier,
 * so it runs first — and retried while the FPS cap has it skip frames.
 */
function captureStill(): Promise<HTMLCanvasElement | undefined> {
  const source = backgroundRenderRef.value?.bgRender?.getElement();
  if (!source?.width || !source.height) return Promise.resolve(undefined);
  const still = document.createElement("canvas");
  still.width = source.width;
  still.height = source.height;
  const ctx = still.getContext("2d", { willReadFrequently: true })!;
  return new Promise((resolve) => {
    const attempt = (left: number) =>
      requestAnimationFrame(() => {
        ctx.clearRect(0, 0, still.width, still.height);
        ctx.drawImage(source, 0, 0);
        const drawn = ctx.getImageData(still.width >> 1, still.height >> 1, 1, 1).data[3] > 0;
        if (drawn) resolve(still);
        else if (left > 1) attempt(left - 1);
        else resolve(undefined);
      });
    attempt(STILL_ATTEMPTS);
  });
}

defineExpose({ captureStill });

let unsubscribeLowFreq: (() => void) | null = null;

onMounted(() => {
  unsubscribeLowFreq = subscribeLowFreqVolume((value) => {
    backgroundRenderRef.value?.bgRender?.setLowFreqVolume?.(setting.dynamicFlowSpeed ? value : 1.0);
  });
});

onUnmounted(() => {
  unsubscribeLowFreq?.();
  unsubscribeLowFreq = null;
});

const backgroundPlaying = computed(() => !props.staticMode);
</script>

<style lang="scss" scoped>
.big-player-background {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
  z-index: -2;
  pointer-events: none;
}

// 画布外层不要挂 filter/opacity 的 will-change 或 filter 过渡：
// 那会把 WebGL 画布强制压进离屏合成层，重采样会抹掉渲染器的抖动、放大色带。
.overlay {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
  z-index: 0;
}
</style>
