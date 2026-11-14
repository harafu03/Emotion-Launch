<template>
  <main class="auth-page">
    <section class="auth-card" aria-labelledby="auth-title">
      <router-link class="brand" to="/login" aria-label="Harafu 홈">
        HARAFU
      </router-link>

      <p class="eyebrow">{{ isRegister ? "JOIN HARAFU" : "WELCOME BACK" }}</p>
      <h1 id="auth-title">{{ isRegister ? "회원가입" : "로그인" }}</h1>
      <p class="subtitle">
        {{
          isRegister
            ? "계정을 만들고 커뮤니티를 시작해 보세요."
            : "계정 정보로 로그인해 주세요."
        }}
      </p>

      <p v-if="successMessage" class="notice success" role="status">
        {{ successMessage }}
      </p>
      <p v-if="errorMessage" class="notice error" role="alert">
        {{ errorMessage }}
      </p>

      <form class="auth-form" @submit.prevent="submit">
        <label for="userId">아이디</label>
        <input
          id="userId"
          v-model.trim="form.userId"
          name="userId"
          type="text"
          autocomplete="username"
          minlength="3"
          maxlength="64"
          pattern="[A-Za-z0-9_-]+"
          placeholder="아이디를 입력해 주세요"
          required
        />

        <template v-if="isRegister">
          <label for="email">이메일</label>
          <input
            id="email"
            v-model.trim="form.email"
            name="email"
            type="email"
            autocomplete="email"
            maxlength="254"
            placeholder="name@example.com"
            required
          />

          <label for="phoneNumber">전화번호</label>
          <input
            id="phoneNumber"
            v-model.trim="form.phoneNumber"
            name="phone_number"
            type="tel"
            autocomplete="tel"
            maxlength="20"
            pattern="\+?[0-9\s()-]{7,20}"
            placeholder="+82 10-1234-5678"
            required
          />
        </template>

        <label for="password">비밀번호</label>
        <input
          id="password"
          v-model="form.password"
          name="password"
          type="password"
          :autocomplete="isRegister ? 'new-password' : 'current-password'"
          minlength="8"
          maxlength="128"
          placeholder="8자 이상 입력해 주세요"
          required
        />

        <button class="submit-button" type="submit" :disabled="loading">
          {{ loading ? "처리 중..." : isRegister ? "계정 만들기" : "로그인" }}
        </button>
      </form>

      <p class="switch-mode">
        {{ isRegister ? "이미 계정이 있으신가요?" : "처음 방문하셨나요?" }}
        <router-link
          :to="{
            name: isRegister ? 'login' : 'register',
            query: $route.query,
          }"
        >
          {{ isRegister ? "로그인" : "회원가입" }}
        </router-link>
      </p>
    </section>
  </main>
</template>

<script>
import { login } from "@/auth";
export default {
  name: "AuthView",
  data() {
    return {
      form: {
        userId: "",
        password: "",
        email: "",
        phoneNumber: "",
      },
      loading: false,
      errorMessage: "",
      successMessage: "",
    };
  },
  computed: {
    isRegister() {
      return this.$route.name === "register";
    },
  },
  watch: {
    "$route.name"() {
      this.errorMessage = "";
      this.successMessage = "";
    },
  },
  methods: {
    async submit() {
      this.loading = true;
      this.errorMessage = "";
      this.successMessage = "";

      try {
        const isRegister = this.isRegister;
        const response = await fetch(
          isRegister ? "/api/users/register" : "/api/users/login",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(
              isRegister
                ? {
                    userId: this.form.userId,
                    password: this.form.password,
                    email: this.form.email,
                    phone_number: this.form.phoneNumber,
                  }
                : {
                    userId: this.form.userId,
                    password: this.form.password,
                  },
            ),
          },
        );
        const result = await response.json();

        if (!response.ok) {
          throw new Error(readErrorMessage(result));
        }

        if (isRegister) {
          await this.$router.replace({
            name: "login",
            query: this.$route.query,
          });
          this.successMessage = "회원가입이 완료되었습니다. 로그인해 주세요.";
          return;
        }

        if (!result || typeof result.accessToken !== "string") {
          throw new Error("로그인 응답에 인증 토큰이 없습니다.");
        }

        login(result.accessToken);
        const redirect = this.$route.query.redirect;
        const destination =
          typeof redirect === "string" &&
          redirect.startsWith("/") &&
          !redirect.startsWith("//")
            ? redirect
            : "/";
        await this.$router.replace(destination);
      } catch (error) {
        this.errorMessage =
          error instanceof TypeError
            ? "서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요."
            : error.message;
      } finally {
        this.loading = false;
      }
    },
  },
};

function readErrorMessage(response) {
  const message = response?.message;
  if (Array.isArray(message)) {
    return message.join(" ");
  }
  if (typeof message === "string") {
    return message;
  }
  return "요청을 처리하지 못했습니다. 입력 정보를 확인해 주세요.";
}
</script>

<style scoped>
.auth-page {
  box-sizing: border-box;
  display: grid;
  min-height: 100vh;
  place-items: center;
  padding: 32px 18px;
  background: radial-gradient(
      ellipse at 12% 10%,
      rgb(101 123 255 / 14%),
      transparent 34%
    ),
    #f5f7fb;
  color: #172033;
  text-align: left;
}

.auth-card {
  box-sizing: border-box;
  width: min(100%, 440px);
  padding: 40px;
  border: 1px solid #e4e8f0;
  border-radius: 18px;
  background: #fff;
  box-shadow: 0 18px 48px rgb(23 32 51 / 8%);
}

.brand {
  display: inline-block;
  margin-bottom: 36px;
  color: #5268d8;
  font-size: 15px;
  font-weight: 800;
  letter-spacing: 0.14em;
  text-decoration: none;
}

.eyebrow {
  margin: 0 0 8px;
  color: #5268d8;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.14em;
}

h1 {
  margin: 0 0 8px;
  font-size: 30px;
}

.subtitle {
  margin: 0 0 26px;
  color: #667085;
  font-size: 14px;
  line-height: 1.6;
}

.auth-form {
  display: grid;
  gap: 9px;
}

.auth-form label {
  margin-top: 8px;
  font-size: 13px;
  font-weight: 650;
}

.auth-form input {
  box-sizing: border-box;
  width: 100%;
  min-height: 46px;
  padding: 0 13px;
  border: 1px solid #d9deea;
  border-radius: 8px;
  color: #172033;
  font: inherit;
}

.auth-form input:focus {
  border-color: #5268d8;
  outline: 3px solid rgb(82 104 216 / 14%);
}

.auth-form input::placeholder {
  color: #98a1b2;
}

.submit-button {
  min-height: 48px;
  margin-top: 18px;
  border: 0;
  border-radius: 8px;
  background: #5268d8;
  color: #fff;
  cursor: pointer;
  font: inherit;
  font-weight: 700;
}

.submit-button:hover:not(:disabled) {
  background: #4056c5;
}

.submit-button:disabled {
  cursor: wait;
  opacity: 0.7;
}

.switch-mode {
  margin: 24px 0 0;
  color: #667085;
  font-size: 13px;
  text-align: center;
}

.switch-mode a {
  margin-left: 4px;
  color: #4056c5;
  font-weight: 700;
  text-decoration: none;
}

.notice {
  margin: 0 0 16px;
  padding: 11px 13px;
  border-radius: 8px;
  font-size: 13px;
  line-height: 1.5;
}

.success {
  background: #ecfdf3;
  color: #027a48;
}

.error {
  background: #fef3f2;
  color: #b42318;
}

@media (max-width: 480px) {
  .auth-card {
    padding: 30px 24px;
  }
}
</style>
