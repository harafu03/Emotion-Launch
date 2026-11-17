<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { authApi, settingsApi, safetyApi } from "@/api";
import type { Block, Page, Report, Settings } from "@/api/types";
import { errorMessage } from "@/api/client";
import { useSessionStore } from "@/stores/session";
import { useUiStore } from "@/stores/ui";
import { dateTime, safeImage, reportReason } from "@/lib/format";
import PaginationBar from "@/components/PaginationBar.vue";
import PageHeader from "@/components/PageHeader.vue";
import StatePanel from "@/components/StatePanel.vue";
import { useResource } from "@/composables/useResource";

const session = useSessionStore();
const ui = useUiStore();
const router = useRouter();
const form = ref<Settings>();
const busy = ref(false);
const actionError = ref("");
const notice = ref("");
const password = ref("");
const blockedId = ref("");
const blockPage = ref(1);
const reportPage = ref(1);
const blocks = useResource<Page<Block>>();
const reports = useResource<Page<Report>>();
const { data, loading, error, load } = useResource<Settings>();
function loadBlocks() {
  return blocks.load(() => safetyApi.blocks(blockPage.value));
}
function loadReports() {
  return reports.load(() => safetyApi.reports(reportPage.value));
}
async function refresh() {
  await load(settingsApi.get);
  if (data.value) form.value = { ...data.value };
}
onMounted(() => {
  void refresh();
  void loadBlocks();
  void loadReports();
});
async function perform(work: () => Promise<unknown>, text: string) {
  if (busy.value) return;
  busy.value = true;
  actionError.value = "";
  notice.value = "";
  try {
    await work();
    notice.value = text;
  } catch (e) {
    actionError.value = errorMessage(e);
  } finally {
    busy.value = false;
  }
}
async function save() {
  if (!form.value) return;
  await perform(async () => {
    const result = await settingsApi.update({
      ...form.value!,
      nickname: form.value!.nickname?.trim() || null,
      profile_image_url: form.value!.profile_image_url?.trim() || null,
    });
    session.settings = result;
    form.value = { ...result };
  }, "설정을 저장했어요.");
}
async function block() {
  if (
    !(await ui.confirm(
      "이 사용자를 차단할까요?",
      "서로 감정과 대화, 게시글을 주고받을 수 없어요.",
      "차단",
      true,
    ))
  )
    return;
  await perform(async () => {
    await safetyApi.block(blockedId.value);
    blockedId.value = "";
    await loadBlocks();
  }, "사용자를 차단했어요.");
}
async function unblock(id: string) {
  if (
    await ui.confirm(
      "차단을 해제할까요?",
      "다시 서로의 이야기를 볼 수 있어요.",
      "해제",
    )
  )
    await perform(async () => {
      await safetyApi.unblock(id);
      await loadBlocks();
    }, "차단을 해제했어요.");
}
async function remove() {
  if (
    !(await ui.confirm(
      "정말 탈퇴하시겠어요?",
      "계정이 비활성화되고 로그인 세션이 종료됩니다.",
      "탈퇴",
      true,
    ))
  )
    return;
  await perform(async () => {
    await authApi.remove(password.value);
    session.deleted();
    await router.replace("/login");
  }, "계정에서 탈퇴했어요.");
}
const reportStatus: Record<string, string> = {
  pending: "접수",
  reviewing: "검토 중",
  resolved: "처리 완료",
  rejected: "반려",
};
const toggles: {
  key: keyof Pick<
    Settings,
    | "account_public"
    | "sender_public"
    | "receive_enabled"
    | "notifications_enabled"
    | "notify_emotion_received"
    | "notify_comments"
    | "notify_conversations"
  >;
  title: string;
  hint: string;
}[] = [
  {
    key: "account_public",
    title: "프로필 공개",
    hint: "프로필 링크에서 닉네임과 이미지를 공개해요.",
  },
  {
    key: "sender_public",
    title: "감정을 보낼 때 닉네임 공개",
    hint: "끄면 익명 사용자로 전달돼요.",
  },
  {
    key: "receive_enabled",
    title: "새로운 감정 받기",
    hint: "끄고 저장하면 발사 대상에서 제외돼요.",
  },
  {
    key: "notifications_enabled",
    title: "알림 사용",
    hint: "새로운 소식을 알림으로 알려드려요.",
  },
  {
    key: "notify_emotion_received",
    title: "감정 수신 알림",
    hint: "새로운 마음이 도착하면 팝업을 표시해요.",
  },
  {
    key: "notify_comments",
    title: "댓글 알림 설정",
    hint: "알림 기본 설정으로 저장해요.",
  },
  {
    key: "notify_conversations",
    title: "대화 신청 알림",
    hint: "대화 신청과 수락 소식을 알려드려요.",
  },
];
</script>
<template>
  <PageHeader
    eyebrow="AT YOUR OWN PACE"
    title="설정과 안전"
    description="마음이 편한 만큼만, 나에게 맞게 조절해요."
  />
  <p v-if="actionError" class="error-text mb-5" role="alert">
    {{ actionError }}
  </p>
  <p v-if="notice" class="success-text mb-5" role="status">{{ notice }}</p>
  <StatePanel :loading="loading" :error="error" @retry="refresh"
    >
<form v-if="form" class="card" @submit.prevent="save">
      <fieldset :disabled="busy">
        <h2 class="card-title">프로필과 감정 수신</h2>
        <div class="dashboard-grid mt-5">
          <label class="field"
            >닉네임<input
              v-model="form.nickname"
              maxlength="64"
              placeholder="마음 여행자" /></label
          ><label class="field"
            >프로필 이미지 URL<input
              v-model="form.profile_image_url"
              type="url"
              maxlength="2048"
              placeholder="https://…"
            /><small class="field-hint">HTTPS 주소만 지원해요.</small></label
          >
        </div>
        <img
          v-if="safeImage(form.profile_image_url)"
          :src="safeImage(form.profile_image_url)"
          alt="프로필 미리보기"
          class="profile-avatar mt-5"
          referrerpolicy="no-referrer"
        /><RouterLink
          v-if="session.user"
          class="text-link mt-3"
          :to="`/profile/${encodeURIComponent(session.user.userId)}`"
          >내 공개 프로필 보기 →</RouterLink
        >
        <div v-for="toggle in toggles" :key="toggle.key" class="toggle-row">
          <div>
            <strong>{{ toggle.title }}</strong
            ><small>{{ toggle.hint }}</small>
          </div>
          <label class="switch"
            ><input
              v-model="form[toggle.key]"
              type="checkbox"
              :aria-label="toggle.title" /><span></span
          ></label>
        </div>
        <label class="field mt-5"
          >수신 빈도<select v-model="form.receive_level">
            <option value="low">적음 · 30분에 최대 1개</option>
            <option value="normal">보통 · 30분에 최대 3개</option>
            <option value="high">많음 · 30분에 최대 5개</option>
          </select></label
        ><button class="btn btn-primary mt-6" :disabled="busy">
          {{ busy ? "저장 중…" : "설정 저장" }}
        </button>
      </fieldset>
    </form>
</StatePanel
  >
  <div class="dashboard-grid mt-6">
    <section class="card">
      <h2 class="card-title">차단한 사용자</h2>
      <form class="flex gap-2 mt-5" @submit.prevent="block">
        <input
          v-model.trim="blockedId"
          aria-label="차단할 사용자 아이디"
          placeholder="공개된 사용자 아이디"
          required
          maxlength="64"
        /><button class="btn btn-secondary" :disabled="busy">차단</button>
      </form>
      <p class="field-hint mt-3">
        익명 게시물의 작성자는 신고 기능을 이용해 주세요.
      </p>
      <StatePanel
        :loading="blocks.loading.value"
        :error="blocks.error.value"
        :empty="blocks.data.value?.items.length === 0"
        title="차단한 사용자가 없어요."
        @retry="loadBlocks"
        >
<div
          v-for="item in blocks.data.value?.items"
          :key="item.id"
          class="story-row flex justify-between items-center gap-3"
        >
          <span class="muted">{{ item.blockedUserId }}</span
          ><button
            class="text-link"
            :disabled="busy"
            @click="unblock(item.blockedUserId)"
          >
            차단 해제
          </button>
        </div>
</StatePanel
      ><PaginationBar
        v-if="blocks.data.value"
        :page="blockPage"
        :total-pages="blocks.data.value.totalPages"
        @change="
          blockPage = $event;
          loadBlocks();
        "
      />
    </section>
    <section class="card">
      <h2 class="card-title">내 신고 처리 현황</h2>
      <StatePanel
        :loading="reports.loading.value"
        :error="reports.error.value"
        :empty="reports.data.value?.items.length === 0"
        title="접수한 신고가 없어요."
        @retry="loadReports"
        >
<article
          v-for="item in reports.data.value?.items"
          :key="item.id"
          class="story-row"
        >
          <span class="tag">{{
            reportStatus[item.status] ?? item.status
          }}</span>
          <p class="muted mt-3">
            {{ reportReason(item.reason) }} · {{ dateTime(item.createdAt) }}
          </p>
          <p v-if="item.resolutionReason" class="body-text mt-2">
            {{ item.resolutionReason }}
          </p>
        </article>
</StatePanel
      ><PaginationBar
        v-if="reports.data.value"
        :page="reportPage"
        :total-pages="reports.data.value.totalPages"
        @change="
          reportPage = $event;
          loadReports();
        "
      />
    </section>
  </div>
  <section class="card mt-6">
    <h2 class="card-title">계정 탈퇴</h2>
    <p class="muted mt-3">탈퇴하려면 현재 비밀번호를 입력해 주세요.</p>
    <form class="flex gap-3 mt-5" @submit.prevent="remove">
      <input
        v-model="password"
        type="password"
        required
        autocomplete="current-password"
        aria-label="탈퇴 확인 비밀번호"
      /><button class="btn btn-danger" :disabled="busy">탈퇴</button>
    </form>
  </section>
</template>
