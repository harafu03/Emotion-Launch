<script setup lang="ts">
import AppIcon from "./AppIcon.vue";
defineProps<{
  page: number;
  totalPages: number;
  total?: number;
  disabled?: boolean;
}>();
defineEmits<{ change: [page: number] }>();
</script>
<template>
  <nav v-if="totalPages > 1" class="pagination" aria-label="페이지 이동">
    <button
      class="btn btn-secondary"
      :disabled="page <= 1 || disabled"
      aria-label="이전 페이지"
      @click="$emit('change', page - 1)"
    >
      <AppIcon name="back" :size="17" />
</button
    ><span aria-live="polite"
      >{{ page }} / {{ totalPages
      }}<small v-if="total !== undefined"> · 전체 {{ total }}개</small></span
    ><button
      class="btn btn-secondary"
      :disabled="page >= totalPages || disabled"
      aria-label="다음 페이지"
      @click="$emit('change', page + 1)"
    >
      <AppIcon name="arrow" :size="17" />
    </button>
  </nav>
</template>
