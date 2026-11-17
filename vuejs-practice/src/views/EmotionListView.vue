<script setup lang="ts">
import { ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { emotionsApi } from "@/api";
import type { EmotionSummary, Page } from "@/api/types";
import { errorMessage } from "@/api/client";
import { useUiStore } from "@/stores/ui";
import { useRealtimeStore } from "@/stores/realtime";
import { dateTime } from "@/lib/format";
import PaginationBar from "@/components/PaginationBar.vue";
import PageHeader from "@/components/PageHeader.vue";
import StatePanel from "@/components/StatePanel.vue";
import { useResource } from "@/composables/useResource";

const route = useRoute();
const router = useRouter();
const ui = useUiStore();
const realtime = useRealtimeStore();
const direction = ref<"sent" | "received">(
  route.query.direction === "sent" ? "sent" : "received",
);
const folder = ref("all");
const page = ref(1);
const actionError = ref("");
const busy = ref(false);
const { data, loading, error, load } = useResource<Page<EmotionSummary>>();
function refresh() {
  return load(() =>
    emotionsApi.list(direction.value, page.value, folder.value),
  );
}
watch([direction, folder], () => {
  page.value = 1;
  void router.replace({ query: { direction: direction.value } });
  void refresh();
});
watch(
  () => realtime.revision,
  () => {
    void refresh();
  },
);
void refresh();
async function change(item: EmotionSummary, remove = false) {
  if (busy.value) return;
  if (
    remove &&
    !(await ui.confirm(
      "보관함에서 지울까요?",
      "내 목록에서만 숨겨집니다. 상대방의 편지와 토론은 유지돼요.",
      "삭제",
      true,
    ))
  )
    return;
  busy.value = true;
  actionError.value = "";
  try {
    if (remove) await emotionsApi.remove(item.id, direction.value);
    else await emotionsApi.archive(item.id, direction.value, !item.archivedAt);
    await refresh();
  } catch (e) {
    actionError.value = errorMessage(e);
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <PageHeader
    eyebrow="LETTERS TO KEEP"
    title="마음 보관함"
    description="주고받은 마음을 오래 간직할 수 있도록."
  />
  <div class="flex flex-wrap justify-between gap-4 mb-5">
    <div class="tabs" role="tablist" aria-label="보관함 방향">
      <button
        role="tab"
        :aria-selected="direction === 'received'"
        @click="direction = 'received'"
      >
        받은 마음
</button
      ><button
        role="tab"
        :aria-selected="direction === 'sent'"
        @click="direction = 'sent'"
      >
        보낸 마음
      </button>
    </div>
    <label class="field"
      >보기<select v-model="folder">
        <option value="all">전체 편지</option>
        <option value="active">일반 보관함</option>
        <option value="archived">따로 보관한 편지</option>
      </select></label
    >
  </div>
  <p v-if="actionError" class="error-text mb-5" role="alert">
    {{ actionError }}
  </p>
  <StatePanel
    :loading="loading"
    :error="error"
    :empty="data?.items.length === 0"
    @retry="refresh"
    >
<div class="mail-grid">
      <article v-for="item in data?.items" :key="item.id" class="card">
        <RouterLink :to="`/emotions/${item.id}`"
          ><span class="tag">{{
            direction === "sent"
              ? "보낸 마음"
              : item.status === "read"
                ? "읽은 마음"
                : "새로운 마음"
          }}</span>
          <h2 class="card-title mt-4">{{ item.title }}</h2>
          <p class="muted mt-3 line-clamp-3">{{ item.content }}</p>
          <p class="muted text-xs mt-5">
            {{ item.anonymousName }} · {{ dateTime(item.createdAt) }}
          </p></RouterLink
        >
        <div class="flex gap-4 mt-4">
          <button class="text-link" :disabled="busy" @click="change(item)">
            {{ item.archivedAt ? "일반 보관함으로" : "따로 보관" }}
</button
          ><button
            class="text-link"
            :disabled="busy"
            @click="change(item, true)"
          >
            삭제
          </button>
        </div>
      </article>
    </div>
</StatePanel
  ><PaginationBar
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
