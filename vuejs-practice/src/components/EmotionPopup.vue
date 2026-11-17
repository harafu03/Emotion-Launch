<script setup lang="ts">
import { computed } from "vue";
import { useRouter } from "vue-router";
import { useRealtimeStore } from "@/stores/realtime";
import { useUiStore } from "@/stores/ui";
import { emotionLabel } from "@/lib/format";
import BaseDialog from "./BaseDialog.vue";
import AppIcon from "./AppIcon.vue";
const realtime = useRealtimeStore();
const ui = useUiStore();
const router = useRouter();
const current = computed(() => realtime.incoming[0]);
async function open() {
  const id = current.value?.emotionId;
  realtime.incoming.shift();
  if (id) await router.push(`/emotions/${id}`);
}
</script>
<template>
  <BaseDialog
    v-if="current && !ui.confirmation && !ui.report"
    title="마음 한 통이 도착했어요."
    @close="realtime.incoming.shift()"
    >
<div class="received-envelope" aria-hidden="true">
      <AppIcon name="inbox" :size="52" /><span>♡</span>
    </div>
    <span class="tag">{{ emotionLabel(current.title).label }}</span>
    <h3 class="mt-3 text-xl font-bold">
      {{ emotionLabel(current.title).title }}
    </h3>
    <p class="muted mt-2">{{ current.anonymousName }} 님이 보내온 마음</p>
    <p class="body-text mt-5 line-clamp-4">{{ current.content }}</p>
    <div class="mt-7 grid gap-3">
      <button class="btn btn-primary" @click="open">
        마음 열어보기<AppIcon name="arrow" :size="17" />
</button
      ><button class="btn btn-quiet" @click="realtime.incoming.shift()">
        나중에 보관함에서 볼게요
      </button>
    </div>
    <p
      v-if="realtime.incoming.length > 1"
      class="muted mt-3 text-center text-xs"
    >
      다음 마음 {{ realtime.incoming.length - 1 }}통이 기다리고 있어요.
    </p>
</BaseDialog
  >
</template>
