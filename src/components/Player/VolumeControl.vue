<template>
  <n-popover
    v-model:show="open"
    trigger="click"
    placement="top"
    :show-arrow="false"
    :style="{
      padding: '0',
      backgroundColor: 'transparent',
      boxShadow: 'none',
      border: 'none',
    }"
  >
    <template #trigger>
      <button
        type="button"
        class="volume-trigger"
        :aria-label="$t('player.controls.volume')"
        :title="`${percent}%`"
        @click.stop
      >
        <n-icon size="20" :component="icon" />
      </button>
    </template>
    <div class="volume-panel" role="group" :aria-label="$t('player.controls.volume')" @click.stop>
      <button
        type="button"
        class="volume-panel-icon"
        :aria-label="$t('player.controls.volume')"
        @click="toggleMute"
      >
        <n-icon size="20" :component="icon" />
      </button>
      <span class="volume-value">{{ percent }}%</span>
      <n-slider
        class="volume-slider"
        :value="playVolume"
        :min="0"
        :max="1"
        :step="0.01"
        :tooltip="false"
        @update:value="updateVolume"
      />
    </div>
  </n-popover>
</template>

<script setup lang="ts">
import { computed, ref } from "vue";
import { NIcon, NPopover, NSlider } from "naive-ui";
import { storeToRefs } from "pinia";
import { VolumeDownRound, VolumeMuteRound, VolumeOffRound, VolumeUpRound } from "@vicons/material";
import { musicStore } from "@/store";

const music = musicStore();
const { persistData } = storeToRefs(music);
const open = ref(false);

const playVolume = computed(() => {
  const value = Number(persistData.value.playVolume);
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 1;
});
const percent = computed(() => Math.round(playVolume.value * 100));
const icon = computed(() =>
  playVolume.value === 0
    ? VolumeOffRound
    : playVolume.value < 0.4
      ? VolumeMuteRound
      : playVolume.value < 0.7
        ? VolumeDownRound
        : VolumeUpRound,
);

const updateVolume = (value: number) => {
  const next = Array.isArray(value) ? Number(value[0]) : Number(value);
  if (!Number.isFinite(next)) return;
  persistData.value.playVolume = Math.max(0, Math.min(1, next));
};

const toggleMute = () => {
  if (persistData.value.playVolume > 0) {
    persistData.value.playVolumeMute = persistData.value.playVolume;
    persistData.value.playVolume = 0;
  } else {
    persistData.value.playVolume =
      persistData.value.playVolumeMute > 0 ? persistData.value.playVolumeMute : 1;
  }
};
</script>

<style lang="scss" scoped>
.volume-trigger {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--apple-secondary, var(--n-text-color-3));
  cursor: pointer;
  transition:
    color var(--duration-150) var(--ease-out),
    background-color var(--duration-150) var(--ease-out);

  &:hover {
    color: var(--apple-text, var(--n-text-color));
    background-color: var(--apple-hover, var(--n-border-color));
  }

  &:active {
    transform: scale(0.94);
  }
}

.volume-panel {
  display: grid;
  grid-template-columns: auto auto minmax(120px, 1fr);
  align-items: center;
  gap: 10px;
  width: 286px;
  padding: 10px 12px;
  box-sizing: border-box;
  border: 1px solid var(--apple-player-border, var(--apple-separator, rgba(0, 0, 0, 0.08)));
  border-radius: 12px;
  background: var(--apple-elevated, #2c2c2e);
  box-shadow: var(--apple-player-shadow, 0 10px 34px rgba(0, 0, 0, 0.24));
}

.volume-panel-icon {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--apple-text, var(--n-text-color));
  cursor: pointer;

  &:hover {
    background: var(--apple-hover, var(--n-border-color));
  }
}

.volume-value {
  min-width: 44px;
  color: var(--apple-text, var(--n-text-color));
  font-size: 0.8125rem;
  font-variant-numeric: tabular-nums;
  text-align: center;
  white-space: nowrap;
}

.volume-slider {
  --n-fill-color: var(--apple-blue, var(--main-color));
  --n-fill-color-hover: var(--apple-blue-hover, var(--main-color));
  --n-handle-color: var(--apple-blue, var(--main-color));
  --n-rail-height: 6px;
  --n-handle-size: 14px;
  width: 100%;

  :deep(.n-slider-rail) {
    height: 6px;
    border-radius: 999px;
    overflow: visible;
    background-color: color-mix(in srgb, var(--apple-text) 20%, transparent);
  }

  :deep(.n-slider-rail__fill) {
    height: 6px;
    border-radius: 999px;
    background-color: var(--apple-blue, var(--main-color)) !important;
  }

  :deep(.n-slider-handle) {
    border-radius: 50%;
    opacity: 0;
  }
}
</style>
