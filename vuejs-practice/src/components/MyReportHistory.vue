<script setup lang="ts">
import { onMounted, ref } from "vue";
import { safetyApi } from "@/api";
import type { Page, Report } from "@/api/types";
import { useResource } from "@/composables/useResource";
import {
  compactDateTime,
  reportReason,
  reportTargetLabels,
} from "@/lib/format";
import PaginationBar from "./PaginationBar.vue";
import StatePanel from "./StatePanel.vue";

const page = ref(1);
const { data, loading, error, load } = useResource<Page<Report>>();
const statusLabels: Record<string, string> = {
  pending: "접수",
  reviewing: "검토 중",
  resolved: "처리 완료",
  rejected: "반려",
};

function refresh(nextPage = page.value) {
  page.value = nextPage;
  return load(() => safetyApi.reports(nextPage));
}

onMounted(() => refresh());
</script>

<template>
  <section class="card" aria-label="내 신고 처리 현황">
    <h2 class="card-title">내 신고 처리 현황</h2>
    <StatePanel
      :loading="loading"
      :error="error"
      :empty="data?.items.length === 0"
      title="접수한 신고가 없어요."
      text=""
      compact
      @retry="refresh()"
    >
      <article v-for="item in data?.items" :key="item.id" class="story-row">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h3 class="font-bold">
            {{ reportTargetLabels[item.targetType] ?? item.targetType }} 신고
            #{{ item.id }}
          </h3>
          <span
            :class="[
              'tag',
              {
                gold: item.status === 'reviewing',
                blue: item.status === 'resolved',
                peach: item.status === 'rejected',
              },
            ]"
          >
            {{ statusLabels[item.status] ?? item.status }}
          </span>
        </div>
        <p class="muted mt-2">
          {{ reportReason(item.reason) }} ·
          <time
            class="whitespace-nowrap tabular-nums"
            :datetime="item.createdAt"
            >{{ compactDateTime(item.createdAt) }}</time
          >
        </p>
        <div v-if="item.resolutionReason" class="report-reply mt-3">
          <h4 class="font-bold text-sm">관리자 답변</h4>
          <p class="body-text mt-1">{{ item.resolutionReason }}</p>
        </div>
        <p v-else class="muted text-sm mt-3">아직 관리자 답변이 없어요.</p>
      </article>
    </StatePanel>
    <PaginationBar
      v-if="data"
      :page="page"
      :total-pages="data.totalPages"
      :total="data.total"
      @change="refresh"
    />
  </section>
</template>

<style scoped>
.report-reply {
  padding: 0.75rem 0.9rem;
  border-radius: 0.65rem;
  background: #f4f6ef;
}
</style>
