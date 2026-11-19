<script setup lang="ts">
import { onMounted, reactive, ref } from "vue";
import { authApi, temperatureApi, subscriptionApi } from "@/api";
import { useSessionStore } from "@/stores/session";
import { errorMessage } from "@/api/client";
import { dateTime, planName, safeImage } from "@/lib/format";
import MyReportHistory from "@/components/MyReportHistory.vue";
import PageHeader from "@/components/PageHeader.vue";
import StatePanel from "@/components/StatePanel.vue";
import { useResource } from "@/composables/useResource";

const session = useSessionStore();
const temp = ref(50);
const saved = ref<number | null>(null);
const busy = ref(false);
const actionError = ref("");
const notice = ref("");
const account = reactive({ email: "", phone_number: "" });
const { data, loading, error, load } =
  useResource<Awaited<ReturnType<typeof subscriptionApi.get>>>();
async function refresh() {
  await load(async () => {
    const [plan, temperature, me] = await Promise.all([
      subscriptionApi.get(),
      temperatureApi.get(),
      authApi.me(),
      session.loadSettings(),
    ]);
    saved.value = temperature.value;
    temp.value = temperature.value ?? 50;
    account.email = me.email;
    account.phone_number = me.phoneNumber;
    return plan;
  });
}
onMounted(refresh);
async function saveTemperature() {
  busy.value = true;
  actionError.value = "";
  try {
    const result = await temperatureApi.update(temp.value);
    saved.value = result.value;
    notice.value = "오늘의 감정 온도를 저장했어요.";
  } catch (e) {
    actionError.value = errorMessage(e);
  } finally {
    busy.value = false;
  }
}
async function saveAccount() {
  busy.value = true;
  actionError.value = "";
  try {
    session.user = await authApi.update(account);
    notice.value = "계정 정보를 저장했어요.";
  } catch (e) {
    actionError.value = errorMessage(e);
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <PageHeader
    eyebrow="MY LITTLE CORNER"
    title="나의 공간"
    description="다른 사람의 마음만큼, 나의 마음도 돌봐주세요."
  /><StatePanel :loading="loading" :error="error" @retry="refresh"
    >
<div class="dashboard-grid">
      <section class="card">
        <img
          v-if="safeImage(session.settings?.profile_image_url)"
          :src="safeImage(session.settings?.profile_image_url)"
          alt="내 프로필"
          class="profile-avatar"
          referrerpolicy="no-referrer"
        />
        <div v-else class="profile-avatar placeholder">♡</div>
        <h2 class="card-title mt-5">{{ session.displayName }}</h2>
        <p class="muted mt-2">
          {{ session.user?.userId }} ·
          {{ dateTime(session.user?.createdAt) }} 가입
        </p>
        <span v-if="data" class="tag gold mt-4">{{ planName[data.plan] }}</span>
        <p class="muted mt-3">
          {{
            session.settings?.sender_public
              ? "감정 발신자 공개"
              : "감정 발신자 익명"
          }}
        </p>
        <RouterLink class="btn btn-secondary mt-5" to="/settings"
          >프로필과 수신 설정</RouterLink
        >
      </section>
      <section class="card">
        <p class="eyebrow">HOW IS YOUR HEART?</p>
        <h2 class="card-title">오늘 내 마음의 온도</h2>
        <p class="muted mt-3">
          차분한 0°부터 뜨거운 100°까지, 내가 느끼는 정도를 기록해요. 다른
          사람에게 공개되지 않아요.
        </p>
        <form class="grid gap-5 mt-6" @submit.prevent="saveTemperature">
          <output class="temperature-value" aria-live="polite"
            >{{ temp }}°</output
          ><label class="field"
            >지금 느끼는 감정의 온도<input
              v-model.number="temp"
              type="range"
              min="0"
              max="100"
              step="1"
            /><span class="flex justify-between field-hint"
              ><span>0° 차분해요</span><span>100° 뜨거워요</span></span
            ></label
          >
          <p class="field-hint">
            {{
              saved === null
                ? "아직 기록한 온도가 없어요."
                : `마지막으로 저장한 온도 ${saved}°`
            }}
            · 스스로 기록하는 값이에요.
          </p>
          <button class="btn btn-primary" :disabled="busy">온도 저장</button>
        </form>
      </section>
      <section class="card">
        <h2 class="card-title">계정 정보</h2>
        <form class="grid gap-4 mt-5" @submit.prevent="saveAccount">
          <label class="field"
            >이메일<input
              v-model.trim="account.email"
              type="email"
              required
              maxlength="254"
              autocomplete="email" /></label
          ><label class="field"
            >전화번호<input
              v-model.trim="account.phone_number"
              type="tel"
              required
              maxlength="20"
              autocomplete="tel" /></label
          ><button class="btn btn-secondary" :disabled="busy">
            계정 정보 저장
          </button>
        </form>
      </section>
      <section class="card">
        <h2 class="card-title">마음의 발자국</h2>
        <div class="grid gap-3 mt-5">
          <RouterLink
            class="btn btn-secondary"
            to="/emotion-list?direction=sent"
            >보낸 마음 보러 가기 →</RouterLink
          ><RouterLink class="btn btn-secondary" to="/emotion-list"
            >받은 마음 보러 가기 →</RouterLink
          ><RouterLink class="btn btn-secondary" to="/chats"
            >나의 대화 →</RouterLink
          >
        </div>
      </section>
    </div>
</StatePanel
  >
  <MyReportHistory class="mt-6" />
  <p v-if="notice" class="success-text mt-5" role="status">{{ notice }}</p>
  <p v-if="actionError" class="error-text mt-5" role="alert">
    {{ actionError }}
  </p>
</template>
