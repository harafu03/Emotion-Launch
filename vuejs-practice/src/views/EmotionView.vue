<script setup lang="ts">
import { submitOnEnter } from "@/lib/forms";
import { computed, onMounted, onUnmounted, ref } from "vue";
import { useDispatchStore } from "@/stores/dispatch";
import { useSessionStore } from "@/stores/session";
import { useRealtimeStore } from "@/stores/realtime";
import { errorMessage } from "@/api/client";
import { emotionTypes, planName, deliveryFailure } from "@/lib/format";
import PageHeader from "@/components/PageHeader.vue";
import StatePanel from "@/components/StatePanel.vue";
const dispatch = useDispatchStore();
const session = useSessionStore();
const realtime = useRealtimeStore();
const publicNickname = computed(() =>
  session.settings?.sender_public ? session.settings.nickname?.trim() : "",
);
const needsNickname = computed(
  () =>
    session.settings?.sender_public &&
    !publicNickname.value &&
    !dispatch.pending,
);
const senderLabel = computed(() => {
  if (!session.settings?.sender_public)
    return "익명 발송 · 당신의 아이디는 전달되지 않아요.";
  if (needsNickname.value)
    return "닉네임을 공개하려면 설정에서 닉네임을 먼저 저장해 주세요.";
  return publicNickname.value
    ? `닉네임 공개 · ${publicNickname.value} 님으로 전달돼요.`
    : "닉네임 공개";
});
const title = ref(dispatch.pending?.title.replace(/^\[[^\]]+\]\s*/, "") ?? "");
const content = ref(dispatch.pending?.content ?? "");
const count = ref(dispatch.pending?.recipientCount ?? 1);
const mood = ref(dispatch.pending?.title.match(/^\[([^\]]+)\]/)?.[1] ?? "기쁨");
const loading = ref(true);
const error = ref("");
const now = ref(Date.now());
const remaining = computed(() =>
  Math.max(
    0,
    Math.ceil(
      (new Date(dispatch.nextAvailableAt ?? 0).getTime() - now.value) / 1000,
    ),
  ),
);
const timer = window.setInterval(() => {
  now.value = Date.now();
}, 1000);
const poller = window.setInterval(() => {
  if (dispatch.isProcessing) void dispatch.poll();
}, 3000);
onUnmounted(() => {
  clearInterval(timer);
  clearInterval(poller);
});
async function load() {
  loading.value = true;
  error.value = "";
  try {
    await Promise.all([dispatch.load(), session.loadSettings()]);
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    loading.value = false;
  }
}
onMounted(load);
async function send() {
  if (needsNickname.value) return;
  await dispatch.send(
    `[${mood.value}] ${title.value}`,
    content.value,
    count.value,
  );
}
</script>
<template>
  <PageHeader
    eyebrow="SEND A LITTLE HEART"
    title="오늘의 마음을 보내요"
    description="당신의 이야기가 누군가에게 작은 위로가 될지도 몰라요."
  /><StatePanel :loading="loading" :error="error" @retry="load"
    >
<div class="compose-grid">
      <section class="card">
        <form class="grid gap-5" @submit.prevent="send">
          <fieldset
            :disabled="
              dispatch.busy || !!dispatch.pending || dispatch.isProcessing
            "
            class="grid gap-5"
          >
            <legend class="card-title mb-5">어떤 마음을 담을까요?</legend>
            <div class="mood-options">
              <button
                v-for="item in emotionTypes"
                :key="item.id"
                type="button"
                :class="['mood-choice', { selected: mood === item.name }]"
                :aria-pressed="mood === item.name"
                @click="mood = item.name"
              >
                {{ item.name }}
              </button>
            </div>
            <label class="field"
              >편지 제목<input
                v-model.trim="title"
                required
                :maxlength="50 - mood.length - 3"
                placeholder="지금 떠오르는 마음 한 줄"
                @keydown.enter="submitOnEnter" /></label
            ><label class="field"
              >나누고 싶은 이야기<textarea
                v-model.trim="content"
                required
                maxlength="10000"
                rows="8"
                placeholder="잘 정리되지 않은 마음도 괜찮아요. 천천히 적어보세요."
                @keydown.enter="submitOnEnter"></textarea
              ><span class="field-hint text-right"
                >{{ content.length }} / 10,000</span
              ></label
            ><label class="field"
              >마음을 전할 인원 <strong>{{ count }}명</strong
              ><input
                v-model.number="count"
                type="range"
                min="1"
                :max="dispatch.subscription?.maxRecipients ?? 10" /><input
                v-model.number="count"
                aria-label="전송 대상 인원"
                type="number"
                min="1"
                :max="dispatch.subscription?.maxRecipients ?? 10"
                required
            /></label>
          </fieldset>
          <p class="muted">
            {{ senderLabel }}
            <RouterLink class="text-link" to="/settings">변경</RouterLink>
          </p>
          <p v-if="dispatch.error" class="error-text" role="alert">
            {{ dispatch.error }}
          </p>
          <p v-if="remaining" class="success-text" role="status">
            다음 마음까지 {{ Math.floor(remaining / 60) }}분
            {{ remaining % 60 }}초, 잠시 쉬어가요.
          </p>
          <button
            type="submit"
            class="btn btn-primary"
            :disabled="
              dispatch.busy ||
              needsNickname ||
              (!dispatch.pending && remaining > 0) ||
              !title ||
              !content
            "
          >
            {{
              dispatch.busy
                ? "마음을 전하고 있어요…"
                : dispatch.pending
                  ? "같은 편지로 전송 확인하기"
                  : "마음 발사하기 ↗"
            }}
          </button>
          <p v-if="dispatch.pending" class="field-hint">
            결과를 확인할 때까지 같은 편지를 유지해요. 다시 누르면 중복 발사
            없이 이어서 확인합니다.
          </p>
        </form>
      </section>
      <aside class="grid gap-5 content-start">
        <section class="card">
          <p class="eyebrow">YOUR LETTER PLAN</p>
          <h2 class="card-title">
            {{ planName[dispatch.subscription?.plan ?? "FREE"] }}
          </h2>
          <p class="muted mt-3">
            최대 {{ dispatch.subscription?.maxRecipients ?? 10 }}명 ·
            {{ (dispatch.subscription?.cooldownSeconds ?? 900) / 60 }}분 간격
          </p>
          <p class="muted mt-4">
            현재 {{ realtime.onlineCount ?? "…" }}명이 함께하고 있어요.
            온라인이며 수신을 허용한 사용자 중 서버가 무작위로 선정해요.
          </p>
          <p class="field-hint mt-3">
            차단 관계와 수신 한도를 제외합니다. 대상이 부족하면 일부에게만
            전달될 수 있어요.
          </p>
        </section>
        <section v-if="dispatch.result" class="card" aria-live="polite">
          <p class="eyebrow">DELIVERY RESULT</p>
          <h2 class="card-title">
            {{
              dispatch.result.status === "processing"
                ? "아직 전달 중이에요"
                : dispatch.result.deliveredCount
                  ? "마음이 닿았어요"
                  : "이번에는 닿지 못했어요"
            }}
          </h2>
          <div class="result-numbers mt-5">
            <div>
              <strong>{{ dispatch.result.deliveredCount }}</strong><small
                >전달 완료</small
              >
            </div>
            <div>
              <strong>{{ dispatch.result.failedCount }}</strong><small
                >미전달</small
              >
            </div>
            <div>
              <strong>{{ dispatch.result.pendingCount }}</strong><small
                >확인 중</small
              >
            </div>
          </div>
          <p
            v-for="reason in dispatch.result.failureReasons"
            :key="reason"
            class="muted mt-3"
          >
            {{ deliveryFailure(reason) }}
          </p>
          <RouterLink
            v-if="dispatch.result.emotionId"
            class="btn btn-secondary mt-5 w-full"
            :to="`/emotions/${dispatch.result.emotionId}`"
            >편지와 토론 보기</RouterLink
          >
        </section>
      </aside>
    </div>
</StatePanel
  >
</template>
