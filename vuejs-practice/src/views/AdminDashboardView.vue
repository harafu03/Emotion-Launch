<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRouter } from "vue-router";
import {
  adminApi,
  type AdminCollection,
  type AdminRow,
  type ReviewStatus,
} from "@/api/admin";
import {
  compactDateTime,
  reportReason,
  reportTargetLabels,
} from "@/lib/format";
import { ApiError, errorMessage } from "@/api/client";
import type { Page, ReportTarget } from "@/api/types";
import { useUiStore } from "@/stores/ui";
import AppIcon from "@/components/AppIcon.vue";
import BaseDialog from "@/components/BaseDialog.vue";

type Column = [key: string, label: string];
const createdAt: Column = ["createdAt", "등록일"];
const author: Column = ["authorId", "작성자"];
const content: Column = ["content", "내용"];
const title: Column = ["title", "제목"];
const sections: {
  name: string;
  icon: string;
  collections: { key: AdminCollection; name: string; columns: Column[] }[];
}[] = [
  {
    name: "신고",
    icon: "flag",
    collections: [
      {
        key: "reports",
        name: "신고",
        columns: [
          ["id", "번호"],
          ["status", "상태"],
          ["targetType", "대상 유형"],
          ["targetId", "대상 ID"],
          ["reporterId", "신고자"],
          ["reportedUserId", "신고 대상 사용자"],
          ["reason", "신고 사유"],
          ["description", "상세 내용"],
          ["resolutionReason", "처리 사유"],
          ["reviewedBy", "처리 관리자"],
          createdAt,
        ],
      },
    ],
  },
  {
    name: "사용자 관리",
    icon: "user",
    collections: [
      {
        key: "users",
        name: "사용자",
        columns: [
          ["userId", "사용자 ID"],
          ["nickname", "닉네임"],
          ["role", "역할"],
          ["accountStatus", "계정 상태"],
          ["createdAt", "가입일"],
        ],
      },
    ],
  },
  {
    name: "대화",
    icon: "chat",
    collections: [
      {
        key: "conversations",
        name: "1:1 대화",
        columns: [
          ["id", "대화 ID"],
          ["status", "상태"],
          ["emotionId", "감정 글 ID"],
          ["emotionAuthorId", "감정 작성자"],
          ["commentAuthorId", "댓글 작성자"],
          createdAt,
        ],
      },
    ],
  },
  {
    name: "댓글",
    icon: "edit",
    collections: [
      {
        key: "board-comments",
        name: "게시판 댓글",
        columns: [
          ["id", "번호"],
          ["boardId", "게시글 ID"],
          author,
          content,
          createdAt,
        ],
      },
      {
        key: "emotion-comments",
        name: "감정 댓글",
        columns: [
          ["id", "번호"],
          ["emotionId", "감정 글 ID"],
          ["parentId", "상위 댓글 ID"],
          author,
          content,
          ["deletedAt", "삭제일"],
          createdAt,
        ],
      },
      {
        key: "history-comments",
        name: "이전 감정 기록 댓글",
        columns: [
          ["id", "번호"],
          ["historyId", "기록 ID"],
          author,
          content,
          createdAt,
        ],
      },
    ],
  },
  {
    name: "글",
    icon: "board",
    collections: [
      {
        key: "boards",
        name: "게시판 글",
        columns: [
          ["id", "번호"],
          ["type", "게시판"],
          ["author", "작성자"],
          title,
          content,
          createdAt,
        ],
      },
      {
        key: "posts",
        name: "이전 게시글",
        columns: [["id", "번호"], author, title, content, createdAt],
      },
      {
        key: "emotions",
        name: "감정 글",
        columns: [
          ["id", "번호"],
          author,
          title,
          content,
          ["senderDeletedAt", "발신자 삭제일"],
          createdAt,
        ],
      },
      {
        key: "emotion-history",
        name: "이전 감정 기록",
        columns: [
          ["id", "번호"],
          ["senderId", "보낸 사람"],
          ["receiverId", "받는 사람"],
          title,
          content,
          ["note", "메모"],
          createdAt,
        ],
      },
    ],
  },
];
const messageColumns: Column[] = [
  ["id", "번호"],
  ["senderId", "보낸 사람"],
  content,
  createdAt,
];
const sectionIndex = ref(0);
const collectionIndex = ref(0);
const section = computed(() => sections[sectionIndex.value]);
const collection = computed(
  () => section.value.collections[collectionIndex.value],
);
const conversationId = ref<number | null>(null);
const columns = computed(() =>
  conversationId.value === null ? collection.value.columns : messageColumns,
);
const hasActions = computed(
  () =>
    conversationId.value === null &&
    ["reports", "users", "conversations"].includes(collection.value.key),
);
const page = ref(1);
const searchInput = ref("");
const userSearch = ref("");
const search = computed(() =>
  collection.value.key === "users" ? userSearch.value : "",
);
function searchUsers(value: string) {
  searchInput.value = value;
  userSearch.value = value.trim();
  page.value = 1;
}
const reload = ref(0);
const result = ref<Page<AdminRow> | null>(null);
const loading = ref(false);
const error = ref("");
const actionError = ref("");
const saving = ref(false);
const reportId = ref<number | null>(null);
const reviewStatus = ref<ReviewStatus>("reviewing");
const reason = ref("");
const router = useRouter();
const ui = useUiStore();

function handleError(cause: unknown) {
  if (cause instanceof ApiError && cause.status === 403) {
    result.value = null;
    reportId.value = null;
    ui.toast("관리자 권한이 필요합니다.", "error");
    void router.replace({ name: "home" });
  }
  return errorMessage(cause);
}

watch(
  [collection, conversationId, page, reload, search],
  async ([selected, detail, currentPage, , term], _, onCleanup) => {
    const controller = new AbortController();
    onCleanup(() => controller.abort());
    loading.value = true;
    error.value = "";
    actionError.value = "";
    result.value = null;
    try {
      const data = await (detail === null
        ? adminApi.list(selected.key, currentPage, controller.signal, term)
        : adminApi.messages(detail, currentPage, controller.signal));
      if (controller.signal.aborted) return;
      if (currentPage > Math.max(1, data.totalPages)) {
        page.value = Math.max(1, data.totalPages);
        return;
      }
      result.value = data;
    } catch (cause) {
      if (!controller.signal.aborted) error.value = handleError(cause);
    } finally {
      if (!controller.signal.aborted) loading.value = false;
    }
  },
  { immediate: true },
);

function selectSection(index: number) {
  sectionIndex.value = index;
  selectCollection(0);
}
function selectCollection(index: number) {
  collectionIndex.value = index;
  showConversation(null);
}
const conversationListPage = ref(1);
function showConversation(id: number | null) {
  if (id !== null) conversationListPage.value = page.value;
  conversationId.value = id;
  page.value = 1;
}
function backToConversations() {
  conversationId.value = null;
  page.value = conversationListPage.value;
}

function display(row: AdminRow, key: string) {
  if (key === "accountStatus")
    return row.deletedAt ? "탈퇴" : row.suspendedAt ? "비활성" : "활성";
  const value = row[key];
  if (value == null || value === "") return "—";
  if (typeof value === "string" && key.endsWith("At"))
    return compactDateTime(value);
  if (key === "reason" && typeof value === "string") return reportReason(value);
  if (key === "targetType" && typeof value === "string")
    return reportTargetLabels[value as ReportTarget] ?? value;
  const labels: Record<string, string> = {
    admin: "관리자",
    user: "일반 사용자",
    pending: "대기 중",
    reviewing: "검토 중",
    resolved: "처리 완료",
    rejected: collection.value.key === "reports" ? "반려" : "거절",
    accepted: "수락",
    canceled: "취소",
    closed: "종료",
    anonymous: "익명",
    general: "일반",
  };
  if (["status", "role", "type"].includes(key) && typeof value === "string")
    return labels[value] ?? value;
  return String(value);
}

function openReview(row: AdminRow) {
  reportId.value = Number(row.id);
  reviewStatus.value =
    row.status === "resolved" || row.status === "rejected"
      ? row.status
      : "reviewing";
  reason.value =
    typeof row.resolutionReason === "string" ? row.resolutionReason : "";
  actionError.value = "";
}

async function saveReview() {
  if (reportId.value === null || !reason.value.trim() || saving.value) return;
  saving.value = true;
  actionError.value = "";
  try {
    const { accountSuspended } = await adminApi.review(
      reportId.value,
      reviewStatus.value,
      reason.value.trim(),
    );
    reportId.value = null;
    reload.value++;
    ui.toast(
      accountSuspended
        ? "신고를 처리하고 대상 계정을 비활성화했습니다."
        : "신고 처리 내용을 저장했습니다.",
    );
  } catch (cause) {
    actionError.value = handleError(cause);
  } finally {
    saving.value = false;
  }
}

async function revokeSessions(userId: string) {
  if (saving.value) return;
  saving.value = true;
  actionError.value = "";
  try {
    if (
      !(await ui.confirm(
        "사용자 세션 종료",
        `${userId} 계정의 기존 로그인 세션을 종료할까요? 사용자는 다시 로그인할 수 있습니다.`,
        "세션 종료",
      ))
    )
      return;
    await adminApi.revokeSessions(userId);
    ui.toast("사용자 세션을 종료했습니다.");
  } catch (cause) {
    actionError.value = handleError(cause);
  } finally {
    saving.value = false;
  }
}

async function changeAccountStatus(row: AdminRow, event: Event) {
  const select = event.target as HTMLSelectElement;
  const activate = select.value === "active";
  select.value = row.suspendedAt ? "suspended" : "active";
  if (saving.value || activate === !row.suspendedAt) return;
  saving.value = true;
  actionError.value = "";
  try {
    const userId = String(row.userId);
    if (activate) {
      await adminApi.reactivateUser(userId);
    } else {
      await adminApi.suspendUser(userId);
    }
    reload.value++;
    ui.toast(
      activate
        ? "계정을 다시 활성화했습니다. 사용자가 다시 로그인할 수 있습니다."
        : "계정을 비활성화하고 로그인 세션을 종료했습니다.",
    );
  } catch (cause) {
    actionError.value = handleError(cause);
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <section class="admin-dashboard">
    <header class="admin-hero">
      <span class="admin-hero-icon"><AppIcon name="shield" :size="27" /></span>
      <h1>관리자 대시보드</h1>
    </header>

    <nav aria-label="관리 항목" class="admin-controls mt-6">
      <button
        v-for="(item, index) in sections"
        :key="item.name"
        type="button"
        :class="['admin-tab', { 'admin-tab-active': sectionIndex === index }]"
        :aria-pressed="sectionIndex === index"
        @click="selectSection(index)"
      >
        <AppIcon :name="item.icon" :size="18" />
        {{ item.name }}
      </button>
    </nav>
    <div
      v-if="section.collections.length > 1"
      class="admin-controls mt-4"
      aria-label="자료 유형"
    >
      <button
        v-for="(item, index) in section.collections"
        :key="item.key"
        type="button"
        :class="[
          'btn',
          collectionIndex === index ? 'btn-primary' : 'btn-secondary',
        ]"
        :aria-pressed="collectionIndex === index"
        @click="selectCollection(index)"
      >
        {{ item.name }}
      </button>
    </div>

    <div class="admin-panel">
      <div class="admin-heading">
        <h2 class="text-xl font-bold">
          {{
            conversationId === null
              ? collection.name
              : `대화 #${conversationId} 메시지`
          }}
        </h2>
        <button
          v-if="conversationId !== null"
          class="btn btn-secondary"
          @click="backToConversations"
        >
          대화 목록
        </button>
        <span v-if="result" class="admin-count">총 {{ result.total }}건</span>
      </div>
      <form
        v-if="collection.key === 'users'"
        class="admin-search mt-4"
        role="search"
        @submit.prevent="searchUsers(searchInput)"
      >
        <label class="admin-search-field">
          <AppIcon name="search" :size="18" />
          <span class="sr-only">닉네임 또는 사용자 ID</span>
          <input
            v-model="searchInput"
            type="search"
            maxlength="64"
            placeholder="닉네임 또는 사용자 ID"
          />
        </label>
        <button class="btn btn-primary" type="submit">검색</button>
        <button
          v-if="search"
          class="btn btn-secondary"
          type="button"
          @click="searchUsers('')"
        >
          초기화
        </button>
      </form>
      <p v-if="actionError && reportId === null" class="mt-4" role="alert">
        {{ actionError }}
      </p>
      <p v-if="loading" class="mt-4" role="status">불러오는 중입니다.</p>
      <div v-else-if="error" class="mt-4" role="alert">
        <p>{{ error }}</p>
        <button class="btn btn-secondary mt-2" @click="reload++">
          다시 시도
        </button>
      </div>
      <p v-else-if="!result?.items.length" class="mt-4 muted">
        {{ search ? "검색 결과가 없습니다." : "등록된 자료가 없습니다." }}
      </p>
      <template v-else>
        <div
          class="admin-table-wrap mt-4"
          tabindex="0"
          role="region"
          aria-label="관리 목록"
        >
          <table class="admin-table">
            <thead>
              <tr>
                <th v-for="[key, label] in columns" :key="key" scope="col">
                  {{ label }}
                </th>
                <th v-if="hasActions" scope="col">관리</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="row in result.items"
                :key="String(row.id ?? row.userId)"
              >
                <td
                  v-for="[key] in columns"
                  :key="key"
                  :class="{ 'admin-date-cell': key.endsWith('At') }"
                >
                  <RouterLink
                    v-if="collection.key === 'reports' && key === 'targetId'"
                    class="text-link"
                    :to="{
                      name: 'admin-report-target',
                      params: { id: String(row.id) },
                    }"
                  >
                    신고 대상 보기 #{{ row.targetId }}
                  </RouterLink>
                  <span
                    v-else-if="
                      key === 'accountStatus' ||
                      key === 'status' ||
                      key === 'role'
                    "
                    :class="[
                      'admin-badge',
                      {
                        'admin-badge-danger':
                          key === 'accountStatus' &&
                          !!row.suspendedAt &&
                          !row.deletedAt,
                        'admin-badge-success':
                          (key === 'accountStatus' &&
                            !row.deletedAt &&
                            !row.suspendedAt) ||
                          (key === 'status' && row.status === 'resolved'),
                        'admin-badge-pending':
                          key === 'status' &&
                          (row.status === 'pending' ||
                            row.status === 'reviewing'),
                      },
                    ]"
                    >{{ display(row, key) }}</span
                  >
                  <template v-else>{{ display(row, key) }}</template>
                  <small
                    v-if="
                      key === 'accountStatus' &&
                      (row.deletedAt || row.suspendedAt)
                    "
                    class="admin-status-date"
                  >
                    {{
                      display(row, row.deletedAt ? "deletedAt" : "suspendedAt")
                    }}
                  </small>
                </td>
                <td v-if="hasActions">
                  <button
                    v-if="collection.key === 'reports'"
                    class="btn btn-secondary"
                    @click="openReview(row)"
                  >
                    신고 처리
                  </button>
                  <button
                    v-else-if="collection.key === 'conversations'"
                    class="btn btn-secondary"
                    @click="showConversation(Number(row.id))"
                  >
                    메시지 보기
                  </button>
                  <div
                    v-else-if="row.role === 'user' && !row.deletedAt"
                    class="admin-user-actions"
                  >
                    <label class="admin-status-field">
                      <span>계정 상태 관리</span>
                      <span
                        class="admin-status-control"
                        :class="{ 'is-suspended': row.suspendedAt }"
                      >
                        <select
                          :value="row.suspendedAt ? 'suspended' : 'active'"
                          class="admin-input admin-status-select"
                          :aria-label="`계정 상태 관리: ${row.userId}`"
                          :disabled="saving"
                          @change="changeAccountStatus(row, $event)"
                        >
                          <option value="suspended">비활성화</option>
                          <option value="active">활성화</option>
                        </select>
                      </span>
                    </label>
                    <button
                      v-if="!row.suspendedAt"
                      class="btn btn-secondary"
                      :disabled="saving"
                      @click="revokeSessions(String(row.userId))"
                    >
                      세션 종료
                    </button>
                  </div>
                  <span v-else>—</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <nav
          v-if="result.totalPages > 1"
          class="admin-controls mt-4"
          aria-label="목록 페이지"
        >
          <button
            class="btn btn-secondary"
            :disabled="page <= 1"
            @click="page--"
          >
            이전
          </button>
          <span>{{ page }} / {{ result.totalPages }}</span>
          <button
            class="btn btn-secondary"
            :disabled="page >= result.totalPages"
            @click="page++"
          >
            다음
          </button>
        </nav>
      </template>
    </div>

    <BaseDialog
      v-if="reportId !== null"
      :title="`신고 #${reportId} 처리`"
      @close="!saving && (reportId = null)"
    >
      <RouterLink
        class="text-link inline-block mt-4"
        :to="{ name: 'admin-report-target', params: { id: reportId } }"
      >
        신고 대상 보기
      </RouterLink>
      <form class="grid gap-4 mt-4" @submit.prevent="saveReview">
        <label class="grid gap-1"
          >처리 상태
          <select v-model="reviewStatus" class="admin-input" :disabled="saving">
            <option value="reviewing">검토 중</option>
            <option value="resolved">처리 완료</option>
            <option value="rejected">반려</option>
          </select>
        </label>
        <p v-if="reviewStatus === 'resolved'" class="admin-notice">
          처리 완료로 저장하면 신고 대상 일반 사용자의 기존 세션이 종료되고
          로그인이 차단됩니다.
        </p>
        <label class="grid gap-1"
          >처리 사유
          <textarea
            v-model="reason"
            class="admin-input"
            rows="4"
            required
            maxlength="2000"
            :disabled="saving"
          />
        </label>
        <p v-if="actionError" role="alert">{{ actionError }}</p>
        <button
          type="submit"
          class="btn btn-primary"
          :disabled="saving || !reason.trim()"
        >
          {{
            reviewStatus === "resolved" ? "처리 완료 및 계정 비활성화" : "저장"
          }}
        </button>
      </form>
    </BaseDialog>
  </section>
</template>

<style scoped>
.admin-dashboard {
  min-width: 0;
  --line: #e4d3c4;
  --admin-surface: #fffbf6;
  --admin-ink: #4b3328;
  --admin-accent: #82503a;
  color: var(--admin-ink);
}
.admin-dashboard .btn-primary {
  background: var(--admin-accent);
  color: #fffaf3;
}
.admin-dashboard .btn-primary:hover:not(:disabled) {
  background: #6b4030;
}
.admin-dashboard .btn-secondary {
  background: #fff7ee;
  border-color: var(--line);
  color: var(--admin-ink);
}
.admin-dashboard .btn-secondary:hover:not(:disabled) {
  background: #f3e4d7;
}
.admin-dashboard .text-link {
  color: #814a33;
}
.admin-controls,
.admin-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
}
.admin-table-wrap {
  overflow: auto;
  border: 1px solid var(--line);
  border-radius: 1rem;
  background: white;
}
.admin-table {
  width: 100%;
  text-align: left;
}
.admin-table th,
.admin-table td {
  padding: 0.85rem 1rem;
  border-bottom: 1px solid var(--line);
  vertical-align: top;
}
.admin-table th {
  background: #efe0d1;
  white-space: nowrap;
}
.admin-table td {
  min-width: 6rem;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.admin-table td.admin-date-cell,
.admin-status-date {
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.admin-table td .btn {
  white-space: nowrap;
}
.admin-table tr:last-child td {
  border-bottom: 0;
}
.admin-input {
  width: 100%;
  border: 1px solid var(--line);
  border-radius: 0.5rem;
  padding: 0.6rem;
  background: white;
}

.admin-hero {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: clamp(1rem, 4vw, 2rem);
  border-radius: 1.2rem;
  background: #80543f;
  color: #fff7ee;
}
.admin-hero h1 {
  font-size: clamp(1.35rem, 4vw, 2rem);
  font-weight: 700;
}
.admin-hero-icon {
  display: grid;
  place-items: center;
  padding: 0.7rem;
  border-radius: 0.8rem;
  background: #a06f54;
}
.admin-tab {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.65rem 0.9rem;
  border: 1px solid var(--line);
  border-radius: 0.65rem;
  background: var(--admin-surface);
}
.admin-tab:hover {
  background: #f7e9dc;
}
.admin-tab-active,
.admin-tab-active:hover {
  background: #f1dbc8;
  border-color: #c28f70;
  color: #693e2d;
  font-weight: 700;
}
.admin-panel {
  margin-top: 1.25rem;
  padding: clamp(0.85rem, 3vw, 1.5rem);
  background: var(--admin-surface);
  border: 1px solid var(--line);
  border-radius: 1rem;
}
.admin-count,
.admin-badge {
  display: inline-block;
  border-radius: 1rem;
  padding: 0.25rem 0.65rem;
  font-size: 0.82rem;
  background: #f2e7dc;
  color: #614537;
  white-space: nowrap;
}
.admin-badge-success {
  background: #f4e6d2;
  color: #644729;
}
.admin-badge-pending {
  background: #fff1d4;
  color: #754815;
}
.admin-badge-danger,
.admin-notice {
  background: #fbe9e6;
  color: #842e25;
}
.admin-notice {
  border-radius: 0.55rem;
  padding: 0.7rem;
}
.admin-search {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}
.admin-search-field {
  display: flex;
  flex: 1 1 13rem;
  align-items: center;
  gap: 0.55rem;
  min-width: 0;
  padding: 0.55rem 0.75rem;
  border: 1px solid #d5b59f;
  border-radius: 0.55rem;
}
.admin-search-field input {
  width: 100%;
  min-width: 0;
  border: 0;
  padding: 0.4rem 0;
  background: transparent;
  box-shadow: none;
  outline: none;
}
.admin-search-field:focus-within {
  outline: 2px solid var(--admin-accent);
  outline-offset: 2px;
}
.admin-status-date {
  display: block;
  margin-top: 0.35rem;
  color: var(--color-muted);
}
.admin-user-actions {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
  min-width: 7.25rem;
}
.admin-status-field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}
.admin-status-field > span:first-child {
  color: var(--color-muted);
  font-size: 0.8rem;
  font-weight: 600;
  white-space: nowrap;
}
.admin-status-control {
  --status-ink: #365340;
  --status-border: #b6c8b3;
  --status-surface: #edf4eb;
  --status-hover: #e2eddf;
  position: relative;
}
.admin-status-control.is-suspended {
  --status-ink: #843e32;
  --status-border: #d9b4aa;
  --status-surface: #fcf0ec;
  --status-hover: #f9e5df;
}
.admin-status-control::before,
.admin-status-control::after {
  position: absolute;
  top: 50%;
  color: var(--status-ink);
  content: "";
  pointer-events: none;
}
.admin-status-control::before {
  left: 0.7rem;
  width: 0.4rem;
  height: 0.4rem;
  border-radius: 50%;
  background: currentColor;
  transform: translateY(-50%);
}
.admin-status-control::after {
  right: 0.8rem;
  width: 0.4rem;
  height: 0.4rem;
  border: solid currentColor;
  border-width: 0 1.5px 1.5px 0;
  transform: translateY(-70%) rotate(45deg);
}
.admin-status-select {
  appearance: none;
  min-height: 2.75rem;
  border-color: var(--status-border);
  border-radius: 0.65rem;
  padding: 0.55rem 1.65rem 0.55rem 1.45rem;
  background: var(--status-surface);
  color: var(--status-ink);
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
}
.admin-status-select:hover:not(:disabled) {
  background: var(--status-hover);
}
.admin-status-select:focus-visible {
  outline: 2px solid var(--status-ink);
  outline-offset: 2px;
}
.admin-status-control:has(:disabled) {
  opacity: 0.65;
}
.admin-status-select:disabled {
  cursor: wait;
}
.admin-table tbody tr:nth-child(even) {
  background: #fdf6ee;
}
.admin-table tbody tr:hover {
  background: #f7eadd;
}
</style>
