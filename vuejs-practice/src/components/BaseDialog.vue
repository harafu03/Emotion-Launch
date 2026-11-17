<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, useId } from "vue";
import AppIcon from "./AppIcon.vue";
defineProps<{ title: string; closeDisabled?: boolean }>();
const emit = defineEmits<{ close: [] }>();
const titleId = useId();
const panel = ref<HTMLElement | null>(null);
const previous = document.activeElement as HTMLElement | null;
const oldOverflow = document.body.style.overflow;
function trap(event: KeyboardEvent) {
  if (event.key !== "Tab") return;
  const focusable = panel.value?.querySelectorAll<HTMLElement>(
    'button:not(:disabled), a[href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex="0"]',
  );
  if (!focusable?.length) {
    event.preventDefault();
    return;
  }
  const first = focusable[0]!;
  const last = focusable[focusable.length - 1]!;
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}
onMounted(async () => {
  document.body.style.overflow = "hidden";
  await nextTick();
  panel.value?.focus();
});
onUnmounted(() => {
  document.body.style.overflow = oldOverflow;
  previous?.focus();
});
</script>
<template>
  <Teleport to="body"
    >
<div class="dialog-backdrop" @click.self="!closeDisabled && emit('close')">
      <section
        ref="panel"
        class="dialog-panel"
        role="dialog"
        aria-modal="true"
        :aria-labelledby="titleId"
        tabindex="-1"
        @keydown="trap"
        @keydown.esc="!closeDisabled && emit('close')"
      >
        <header class="flex items-start justify-between gap-4">
          <h2 :id="titleId" class="text-xl font-bold">{{ title }}</h2>
          <button
            type="button"
            class="icon-button"
            aria-label="닫기"
            :disabled="closeDisabled"
            @click="emit('close')"
          >
            <AppIcon name="close" />
          </button>
        </header>
        <slot />
      </section>
</div
  >
</Teleport>
</template>
