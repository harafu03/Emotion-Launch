<script setup lang="ts">
import { computed, reactive, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { authApi } from "@/api";
import { errorMessage } from "@/api/client";
import { useSessionStore } from "@/stores/session";
import { safeRedirect } from "@/lib/format";
import LetterIllustration from "@/components/LetterIllustration.vue";
const route = useRoute();
const router = useRouter();
const session = useSessionStore();
const register = computed(() => route.name === "register");
const form = reactive({
  userId: "",
  email: "",
  identifier: "",
  phone_number: "",
  password: "",
  confirm: "",
});
const busy = ref(false);
const error = ref("");
const notice = ref("");
async function submit() {
  if (busy.value) return;
  error.value = "";
  notice.value = "";
  if (register.value && form.password !== form.confirm) {
    error.value = "비밀번호가 서로 달라요.";
    return;
  }
  busy.value = true;
  try {
    if (register.value) {
      await authApi.register({
        userId: form.userId,
        email: form.email,
        phone_number: form.phone_number,
        password: form.password,
      });
      await router.replace({ name: "login", query: route.query });
      notice.value = "가입을 환영해요. 이제 로그인해 주세요.";
      form.password = "";
      form.confirm = "";
    } else {
      await session.login(form.identifier, form.password);
      await router.replace(safeRedirect(route.query.redirect));
    }
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <div class="auth-layout">
    <section class="auth-story">
      <p class="eyebrow">A LITTLE SPACE FOR YOUR HEART</p>
      <h1>오늘의 마음을,<br />가만히 놓아두세요.</h1>
      <p class="muted mt-5">
        이름 없이 건네는 이야기에도<br />따뜻한 답장이 돌아올 수 있으니까요.
      </p>
      <LetterIllustration class="mt-8" />
    </section>
    <section class="card">
      <p class="eyebrow">WELCOME TO HARAFU</p>
      <h2 class="text-2xl font-bold">
        {{ register ? "처음 만나는 마음" : "다시 만나 반가워요" }}
      </h2>
      <p class="muted mt-2">
        {{
          register
            ? "작은 쉼터에 함께할 계정을 만들어요."
            : "로그인하고 오늘의 마음을 나눠보세요."
        }}
      </p>
      <p v-if="notice" class="success-text mt-4" role="status">{{ notice }}</p>
      <form class="grid gap-4 mt-6" @submit.prevent="submit">
        <label v-if="register" class="field"
          >아이디<input
            v-model.trim="form.userId"
            required
            minlength="3"
            maxlength="64"
            pattern="[A-Za-z0-9_-]+"
            autocomplete="username"
            placeholder="영문, 숫자, 밑줄, 하이픈" /></label
        ><label v-if="register" class="field"
          >이메일<input
            v-model.trim="form.email"
            required
            type="email"
            maxlength="254"
            autocomplete="email"
            placeholder="hello@example.com" /></label
        ><label v-if="!register" class="field"
          >아이디 또는 이메일<input
            v-model.trim="form.identifier"
            required
            type="text"
            maxlength="254"
            autocomplete="username"
            autocapitalize="none"
            :spellcheck="false"
            placeholder="아이디 또는 hello@example.com" /></label
        ><label v-if="register" class="field"
          >전화번호<input
            v-model.trim="form.phone_number"
            required
            type="tel"
            maxlength="20"
            pattern="\+?[0-9\s()-]{7,20}"
            autocomplete="tel"
            placeholder="010-1234-5678" /></label
        ><label class="field"
          >비밀번호<input
            v-model="form.password"
            required
            type="password"
            minlength="8"
            maxlength="128"
            :autocomplete="register ? 'new-password' : 'current-password'"
            placeholder="8자 이상 입력해 주세요" /></label
        ><label v-if="register" class="field"
          >비밀번호 확인<input
            v-model="form.confirm"
            required
            type="password"
            autocomplete="new-password"
        /></label>
        <p
          v-if="error || session.bootstrapError"
          class="error-text"
          role="alert"
        >
          {{ error || session.bootstrapError }}
        </p>
        <button class="btn btn-primary" :disabled="busy">
          {{
            busy
              ? "잠시만 기다려 주세요…"
              : register
                ? "함께 시작하기"
                : "로그인"
          }}
        </button>
      </form>
      <p class="muted mt-6 text-center">
        {{ register ? "이미 계정이 있나요?" : "처음 오셨나요?" }}
        <RouterLink
          class="text-link"
          :to="{ name: register ? 'login' : 'register', query: route.query }"
          >{{ register ? "로그인" : "회원가입" }} →</RouterLink
        >
      </p>
    </section>
  </div>
</template>
