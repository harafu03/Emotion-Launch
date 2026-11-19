<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { useSessionStore } from "@/stores/session";
import { useRealtimeStore } from "@/stores/realtime";
import { useUiStore } from "@/stores/ui";
import { useDispatchStore } from "@/stores/dispatch";
import { refreshSession } from "@/api/client";
import AppIcon from "@/components/AppIcon.vue";
import BaseDialog from "@/components/BaseDialog.vue";
import ReportDialog from "@/components/ReportDialog.vue";
import EmotionPopup from "@/components/EmotionPopup.vue";
const session = useSessionStore();
const realtime = useRealtimeStore();
const ui = useUiStore();
const router = useRouter();
const route = useRoute();
const menuOpen = ref(false);
const navigation = [
  { to: "/", name: "마음 쉼터", icon: "home" },
  { to: "/emotion", name: "마음 보내기", icon: "send" },
  { to: "/emotion-list", name: "마음 보관함", icon: "inbox" },
  { to: "/chats", name: "작은 대화", icon: "chat" },
];
const spaces = [
  { to: "/boards/anonymous", name: "익명 이야기", icon: "leaf" },
  { to: "/boards/general", name: "일상 이야기", icon: "board" },
];
const mobileItems = [
  ...navigation,
  { to: "/me", name: "내 공간", icon: "user" },
];
const modalOpen = computed(
  () =>
    !!ui.confirmation ||
    !!ui.report ||
    realtime.incoming.length > 0 ||
    menuOpen.value,
);
watch(
  () => [session.token, session.user?.userId] as const,
  ([token, userId], previous) => {
    if (previous && previous[1] !== userId) {
      realtime.disconnect();
      useDispatchStore().reset();
      ui.reset();
      menuOpen.value = false;
    }
    if (token) {
      realtime.connect(token);
      void session.loadSettings().catch(() => undefined);
    } else {
      realtime.disconnect();
      useDispatchStore().reset();
      if (session.initialized && route.meta.requiresAuth)
        void router.replace({
          name: "login",
          query: { redirect: route.fullPath },
        });
    }
  },
  { immediate: true },
);
watch(
  () => session.isAdmin,
  (isAdmin) => {
    if (!isAdmin && session.authenticated && route.meta.requiresAdmin)
      void router.replace({ name: "home" });
  },
);
watch(
  () => route.fullPath,
  () => {
    menuOpen.value = false;
  },
);
async function resume() {
  if (
    document.visibilityState !== "visible" ||
    !session.authenticated ||
    realtime.status === "connected"
  )
    return;
  try {
    const value = await refreshSession();
    realtime.connect(value.accessToken);
  } catch {
    /* request errors remain available in page UI */
  }
}
onMounted(() => document.addEventListener("visibilitychange", resume));
onUnmounted(() => {
  document.removeEventListener("visibilitychange", resume);
  realtime.disconnect();
});
async function logout() {
  if (
    !(await ui.confirm(
      "잠시 쉬었다 갈까요?",
      "다시 돌아오면 마음 보관함에서 이야기를 이어갈 수 있어요.",
      "로그아웃",
    ))
  )
    return;
  try {
    await session.logout();
  } catch {
    ui.toast("이 기기에서 로그아웃했어요. 서버 연결을 확인해 주세요.", "info");
  }
  await router.push("/login");
}
</script>
<template>
  <a href="#main-content" class="skip-link">본문으로 바로가기</a>
  <div
    :class="['app-shell', { 'guest-shell': !session.authenticated }]"
    :inert="modalOpen || undefined"
  >
    <aside v-if="session.authenticated" class="sidebar">
      <RouterLink to="/" class="brand"
        ><span class="brand-mark"><AppIcon name="leaf" :size="26" /></span
        ><span>하라후<small>HARAFU</small></span></RouterLink
      >
      <p class="sidebar-intro">마음이 잠시 쉬어가는 곳</p>
      <nav aria-label="주 메뉴" class="navigation">
        <RouterLink
          v-for="item in navigation"
          :key="item.to"
          :to="item.to"
          :class="[
            'nav-link',
            {
              active:
                item.to === '/'
                  ? route.path === '/'
                  : route.path.startsWith(item.to),
            },
          ]"
          ><AppIcon :name="item.icon" /><span>{{ item.name }}</span
          ><span v-if="item.to === '/emotion'" class="nav-spark"
            >↗</span
          ></RouterLink
        >
      </nav>
      <p class="nav-caption">함께 나누는 공간</p>
      <nav aria-label="게시판" class="navigation">
        <RouterLink
          v-for="item in spaces"
          :key="item.to"
          :to="item.to"
          class="nav-link"
          active-class="active"
          ><AppIcon :name="item.icon" /><span>{{ item.name }}</span></RouterLink
        >
      </nav>
      <div class="sidebar-bottom">
        <RouterLink to="/subscriptions" class="subscription-note"
          ><AppIcon name="crown" />
          <div>
            <strong>조금 더 많은 마음을</strong
            ><small>나에게 맞는 구독 알아보기</small>
          </div>
          <AppIcon name="chevron" :size="15"
        /></RouterLink>
        <nav aria-label="내 계정">
          <RouterLink
            v-if="session.isAdmin"
            to="/admin"
            class="nav-link"
            active-class="active"
          ><AppIcon name="settings" />관리자 대시보드</RouterLink>
          <RouterLink to="/settings" class="nav-link" active-class="active"
            ><AppIcon name="settings" />수신 설정</RouterLink
          ><RouterLink to="/me" class="nav-link" active-class="active"
            ><AppIcon name="user" />나의 공간</RouterLink
          ><button class="nav-link w-full" @click="logout">
            <AppIcon name="logout" />로그아웃
          </button>
        </nav>
        <p class="sidebar-footer">
          나의 속도로, 나의 마음대로.<br />오늘도 함께라서 다행이에요.
        </p>
      </div>
    </aside>
    <div class="main-column">
      <header class="topbar">
        <div class="flex items-center gap-3">
          <button
            v-if="session.authenticated"
            class="icon-button mobile-only"
            aria-label="전체 메뉴 열기"
            @click="menuOpen = true"
          >
            <AppIcon name="board" />
</button
          ><RouterLink to="/" class="mobile-brand"
            ><AppIcon name="leaf" :size="23" />하라후</RouterLink
          ><span class="desktop-only topbar-label"
            >작은 마음이 모여, 따뜻한 하루가 돼요.</span
          >
        </div>
        <div v-if="session.authenticated" class="flex items-center gap-4">
          <span :class="['connection-pill', realtime.status]" role="status"
            ><i></i
            >{{
              realtime.status === "connected"
                ? `${realtime.onlineCount ?? "…"}명과 함께`
                : realtime.status === "connecting"
                  ? "연결 중"
                  : "실시간 연결 끊김"
            }}</span
          ><RouterLink to="/me" class="avatar-mini" aria-label="나의 공간"
            ><AppIcon name="user" :size="20"
          /></RouterLink>
        </div>
        <RouterLink v-else to="/login" class="muted text-sm"
          >당신의 마음을 환영해요</RouterLink
        >
      </header>
      <main
        id="main-content"
        tabindex="-1"
        :class="['main-content', { 'auth-content': route.meta.guestOnly }]"
      >
        <div v-if="!session.initialized" class="state-panel" role="status">
          <AppIcon name="leaf" :size="35" />
          <p>마음 쉼터를 준비하고 있어요.</p>
        </div>
        <RouterView v-else-if="!route.meta.requiresAdmin || session.isAdmin" v-slot="{ Component }">
          <Transition name="page" mode="out-in">
            <div :key="(session.user?.userId ?? 'guest') + route.fullPath">
              <component
                :is="Component"
                :key="
                  String(route.name) +
                  String(route.params.id ?? '') +
                  String(route.params.type ?? '')
                "
              />
            </div>
          </Transition>
        </RouterView>
      </main>
      <footer class="page-footer">
        하라후 <span>·</span> 모든 마음은 존중받아야 하니까요.<span
          class="desktop-only"
          >서로의 이야기를 다정하게 들어주세요.</span
        >
      </footer>
    </div>
    <nav
      v-if="session.authenticated"
      class="mobile-bottom"
      aria-label="하단 메뉴"
    >
      <RouterLink
        v-for="item in mobileItems"
        :key="item.to"
        :to="item.to"
        :class="{
          active:
            item.to === '/'
              ? route.path === '/'
              : route.path.startsWith(item.to),
        }"
        ><AppIcon :name="item.icon" :size="21" /><span>{{
          item.name
        }}</span></RouterLink
      >
    </nav>
  </div>
  <div class="toast-stack" aria-live="polite" aria-atomic="false">
    <div
      v-for="toast in ui.toasts"
      :key="toast.id"
      :class="['toast', toast.tone]"
    >
      <AppIcon
        :name="toast.tone === 'error' ? 'cloud' : 'check'"
        :size="18"
      /><RouterLink v-if="toast.to" :to="toast.to">{{ toast.text }}</RouterLink
      ><span v-else>{{ toast.text }}</span
      ><button aria-label="알림 닫기" @click="ui.dismiss(toast.id)">
        <AppIcon name="close" :size="16" />
      </button>
    </div>
  </div>
  <BaseDialog
    v-if="ui.confirmation"
    :title="ui.confirmation.title"
    @close="ui.answer(false)"
  >
    <p class="muted mt-4">{{ ui.confirmation.text }}</p>
    <div class="mt-7 flex justify-end gap-3">
      <button class="btn btn-secondary" @click="ui.answer(false)">취소</button
      ><button
        :class="['btn', ui.confirmation.danger ? 'btn-danger' : 'btn-primary']"
        @click="ui.answer(true)"
      >
        {{ ui.confirmation.label }}
      </button>
    </div>
  </BaseDialog>
  <ReportDialog v-if="ui.report" :key="`${ui.report.type}-${ui.report.id}`" />
  <EmotionPopup />
  <BaseDialog
    v-if="menuOpen"
    title="어디에서 쉬어갈까요?"
    @close="menuOpen = false"
  >
    <nav class="mt-5 grid gap-2" aria-label="전체 메뉴">
      <RouterLink
        v-for="item in [
          ...navigation,
          ...spaces,
          { to: '/me', name: '나의 공간', icon: 'user' },
          { to: '/settings', name: '수신 설정', icon: 'settings' },
          { to: '/subscriptions', name: '구독 관리', icon: 'crown' },
          ...(session.isAdmin ? [{ to: '/admin', name: '관리자 대시보드', icon: 'settings' }] : []),
        ]"
        :key="item.to"
        :to="item.to"
        class="nav-link"
        @click="menuOpen = false"
        ><AppIcon :name="item.icon" />{{ item.name }}</RouterLink
      >
    </nav>
  </BaseDialog>
</template>
