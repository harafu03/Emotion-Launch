<script setup lang="ts">
import AppIcon from "./AppIcon.vue";
withDefaults(
  defineProps<{
    loading?: boolean;
    error?: string;
    empty?: boolean;
    title?: string;
    text?: string;
    compact?: boolean;
  }>(),
  {
    error: "",
    title: "아직 도착한 이야기가 없어요.",
    text: "서두르지 않아도 괜찮아요. 마음이 닿으면 여기에 모아둘게요.",
  },
);
defineEmits<{ retry: [] }>();
</script>
<template>
  <div v-if="loading" class="state-panel" role="status" aria-live="polite">
    <span class="loading-leaf"><AppIcon name="leaf" :size="30" /></span>
    <p>차근차근 불러오는 중이에요.</p>
  </div>
  <div v-else-if="error" class="state-panel state-error" role="alert">
    <AppIcon name="cloud" :size="32" />
    <h3>잠시 연결이 멈췄어요.</h3>
    <p>{{ error }}</p>
    <button class="btn btn-secondary mt-4" @click="$emit('retry')">
      <AppIcon name="refresh" :size="16" />다시 시도
    </button>
  </div>
  <div v-else-if="empty" :class="['state-panel', { 'py-6!': compact }]">
    <span class="empty-art"><AppIcon name="inbox" :size="30" /></span>
    <h3>{{ title }}</h3>
    <p>{{ text }}</p>
    <slot name="action" />
  </div>
  <slot v-else />
</template>
