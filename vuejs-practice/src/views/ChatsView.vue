<script setup lang="ts">
import { onMounted, ref, watch } from "vue";
import { chatsApi } from "@/api";
import type { Conversation, Page } from "@/api/types";
import { useRealtimeStore } from "@/stores/realtime";
import { conversationLabel, dateTime } from "@/lib/format";
import PaginationBar from "@/components/PaginationBar.vue";
import PageHeader from "@/components/PageHeader.vue";
import StatePanel from "@/components/StatePanel.vue";
import { useResource } from "@/composables/useResource";

const realtime = useRealtimeStore();
const page = ref(1);
const { data, loading, error, load } = useResource<Page<Conversation>>();
function refresh() {
  return load(() => chatsApi.list(page.value));
}
onMounted(refresh);
watch(() => realtime.revision, refresh);
</script>
<template>
  <PageHeader
    eyebrow="JUST BETWEEN US"
    title="작은 대화"
    description="서로의 동의로 시작하는, 둘만의 다정한 공간."
  />
  <section class="card">
    <StatePanel
      :loading="loading"
      :error="error"
      :empty="data?.items.length === 0"
      title="아직 시작된 대화가 없어요."
      text="감정 토론에서 마음이 닿았다면 대화를 신청해 보세요."
      @retry="refresh"
      >
<RouterLink
        v-for="room in data?.items"
        :key="room.id"
        :to="`/chats/${room.id}`"
        class="story-row flex items-center justify-between gap-4"
        ><div>
          <span :class="['tag', { peach: room.status === 'pending' }]">{{
            conversationLabel[room.status]
          }}</span>
          <h2 class="font-bold mt-3">
            편지 #{{ room.emotionId }}에서 시작된 대화
          </h2>
          <p class="muted text-xs mt-2">
            {{ room.isRequester ? "내가 보낸 신청" : "나에게 온 신청" }} ·
            {{ dateTime(room.updatedAt) }}
          </p>
        </div>
        <span>→</span></RouterLink
      >
</StatePanel
    >
  </section>
  <PaginationBar
    v-if="data"
    :page="page"
    :total-pages="data.totalPages"
    :total="data.total"
    @change="
      page = $event;
      refresh();
    "
  />
</template>
