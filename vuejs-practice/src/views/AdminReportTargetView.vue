<script setup lang="ts">
import { computed, onMounted, onScopeDispose, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { adminApi, type AdminReportTarget, type AdminRow } from "@/api/admin";
import type { Page } from "@/api/types";
import { useResource } from "@/composables/useResource";
import {
  compactDateTime,
  reportReason,
  reportTargetLabels,
} from "@/lib/format";
import PageHeader from "@/components/PageHeader.vue";
import PaginationBar from "@/components/PaginationBar.vue";
import StatePanel from "@/components/StatePanel.vue";

const route = useRoute();
const reportId = Number(route.params.id);
const { data: report, loading, error, load } = useResource<AdminReportTarget>();
const messages = useResource<Page<AdminRow>>();
const messagePage = ref(1);
const conversationId = computed(() =>
  report.value?.targetType === "conversation"
    ? Number(report.value.target?.id)
    : 0,
);
const boardId = computed(() => {
  if (report.value?.targetType === "post") return report.value.target?.id;
  if (report.value?.targetType === "board_comment")
    return report.value.target?.boardId;
  return null;
});
const targetLabel = computed(() =>
  report.value
    ? (reportTargetLabels[report.value.targetType] ?? "신고 대상")
    : "신고 대상",
);

function refresh() {
  return load(() => adminApi.reportTarget(reportId));
}

let messageRequest: AbortController | undefined;
onScopeDispose(() => messageRequest?.abort());

function loadMessages() {
  messageRequest?.abort();
  if (!conversationId.value) return;
  const controller = new AbortController();
  messageRequest = controller;
  return messages.load(() =>
    adminApi.messages(
      conversationId.value,
      messagePage.value,
      controller.signal,
    ),
  );
}

onMounted(refresh);
watch([conversationId, messagePage], loadMessages);
</script>

<template>
  <PageHeader :title="`신고 #${reportId} 대상`">
    <RouterLink class="btn btn-secondary" :to="{ name: 'admin' }"
      >신고 목록</RouterLink
    >
  </PageHeader>
  <StatePanel :loading="loading" :error="error" @retry="refresh">
    <div v-if="report" class="grid gap-5">
      <section class="card">
        <h2 class="card-title">신고 사유</h2>
        <p class="body-text mt-3">{{ reportReason(report.reason) }}</p>
        <p v-if="report.description" class="body-text mt-2">
          {{ report.description }}
        </p>
      </section>

      <section class="card">
        <span class="tag">{{ targetLabel }} #{{ report.targetId }}</span>
        <p v-if="!report.target" class="body-text mt-4">
          신고 대상이 삭제되었거나 찾을 수 없습니다.
        </p>
        <template v-else>
          <h2 v-if="report.target.title" class="card-title mt-4">
            {{ report.target.title }}
          </h2>
          <p
            v-if="report.target.author || report.target.authorId"
            class="muted mt-3"
          >
            작성자 {{ report.target.author ?? report.target.authorId }}
          </p>
          <p
            v-if="report.target.boardId || report.target.emotionId"
            class="muted mt-2"
          >
            {{ report.target.boardId ? "게시글" : "감정 글" }}
            #{{ report.target.boardId ?? report.target.emotionId }}
          </p>
          <p v-if="report.targetType === 'user'" class="body-text mt-4">
            {{ report.target.nickname || report.target.userId }} ·
            {{
              report.target.deletedAt
                ? "탈퇴"
                : report.target.suspendedAt
                  ? "비활성"
                  : "활성"
            }}
          </p>
          <p v-else-if="report.target.deletedAt" class="body-text mt-4">
            삭제된 댓글입니다.
          </p>
          <p v-else-if="report.target.content" class="body-text mt-4">
            {{ report.target.content }}
          </p>
          <RouterLink
            v-if="boardId"
            class="btn btn-secondary mt-4"
            :to="{ name: 'post', params: { id: String(boardId) } }"
          >
            게시판 원문 보기
          </RouterLink>

          <template v-if="conversationId">
            <p class="muted mt-3">
              {{ report.target.emotionAuthorId }} ·
              {{ report.target.commentAuthorId }}
            </p>
            <h2 class="card-title mt-5">대화 메시지</h2>
            <StatePanel
              :loading="messages.loading.value"
              :error="messages.error.value"
              :empty="messages.data.value?.items.length === 0"
              title="저장된 메시지가 없습니다."
              @retry="loadMessages"
            >
              <article
                v-for="message in messages.data.value?.items"
                :key="String(message.id)"
                class="story-row"
              >
                <p class="muted text-sm">
                  {{ message.senderId }} ·
                  <time
                    class="whitespace-nowrap tabular-nums"
                    :datetime="String(message.createdAt)"
                    >{{ compactDateTime(String(message.createdAt)) }}</time
                  >
                </p>
                <p class="body-text mt-2">{{ message.content }}</p>
              </article>
              <PaginationBar
                v-if="messages.data.value"
                :page="messagePage"
                :total-pages="messages.data.value.totalPages"
                @change="messagePage = $event"
              />
            </StatePanel>
          </template>
        </template>
      </section>
    </div>
  </StatePanel>
</template>
