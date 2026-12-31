<template>
  <n-tooltip placement="right" :disabled="!collapsed" :delay="300">
    <template #trigger>
      <router-link :to="to" :class="['sidebar-item', { collapsed }]" @click="$emit('navigate')">
        <span class="sidebar-item-icon-slot">
          <n-icon class="sidebar-item-icon" :size="16" :component="icon" />
          <span v-if="badge" class="sidebar-item-badge" />
        </span>
        <span :class="['sidebar-item-label', { hidden: collapsed }]">{{ label }}</span>
      </router-link>
    </template>
    {{ label }}
  </n-tooltip>
</template>

<script setup>
import { NIcon, NTooltip } from "naive-ui";

defineProps({
  to: { type: [String, Object], required: true },
  icon: { type: Object, required: true },
  label: { type: String, required: true },
  collapsed: { type: Boolean, default: false },
  badge: { type: Boolean, default: false },
});

defineEmits(["navigate"]);
</script>

<style lang="scss" scoped>
.sidebar-item {
  display: grid;
  grid-template-columns: var(--sidebar-item-slot, 40px) minmax(0, 1fr);
  align-items: center;
  width: 100%;
  min-height: 36px;
  padding: 0;
  border-radius: var(--sidebar-control-radius, 10px);
  text-decoration: none;
  color: var(--sidebar-text, var(--n-text-color));
  transition:
    background-color var(--duration-150) var(--ease-out),
    color var(--duration-150) var(--ease-out);
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;

  &.collapsed {
    grid-template-columns: var(--sidebar-item-slot, 40px) 0;
  }

  @media (hover: hover) {
    &:hover {
      background-color: var(--sidebar-hover-bg, var(--n-border-color));
    }
  }

  &:active {
    transform: scale(0.97);
    transition: transform var(--duration-150) var(--ease-out);
  }

  &.router-link-active {
    color: var(--sidebar-text, var(--n-text-color));
    background-color: var(--sidebar-active-bg, var(--surface-selected));
    font-weight: 500;

    .sidebar-item-icon {
      color: var(--apple-blue, var(--sidebar-accent, var(--main-color)));
    }
  }
}

.sidebar-item-icon-slot {
  position: relative;
  width: var(--sidebar-item-slot, 40px);
  min-width: var(--sidebar-item-slot, 40px);
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.sidebar-item-badge {
  position: absolute;
  top: 7px;
  right: 10px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background-color: #f53f3f;
  box-shadow: 0 0 0 2px var(--app-shell-bg, var(--layout-bg, #fff));
}

.sidebar-item-icon {
  color: var(--apple-blue, var(--sidebar-accent, var(--main-color)));
  transition:
    color var(--duration-150) var(--ease-out),
    transform var(--duration-300) var(--ease-out);
}

.sidebar-item-label {
  min-width: 0;
  padding-right: 10px;
  font-size: 0.875rem;
  line-height: 20px;
  overflow: hidden;
  text-overflow: ellipsis;
  text-align: left;
  opacity: 1;
  transform: translateX(0);
  transition:
    opacity var(--duration-200) var(--ease-out) var(--duration-100),
    transform var(--duration-300) var(--ease-out);

  &.hidden {
    opacity: 0;
    transform: translateX(-4px);
    transition:
      opacity var(--duration-100) var(--ease-out),
      transform var(--duration-300) var(--ease-out);
  }
}
</style>
