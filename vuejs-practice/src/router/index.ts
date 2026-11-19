import { createRouter, createWebHistory } from "vue-router";
import { useSessionStore } from "@/stores/session";
const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  scrollBehavior: (_to, _from, saved) => saved ?? { top: 0 },
  routes: [
    {
      path: "/login",
      name: "login",
      component: () => import("@/views/AuthView.vue"),
      meta: { guestOnly: true, title: "로그인" },
    },
    {
      path: "/register",
      name: "register",
      component: () => import("@/views/AuthView.vue"),
      meta: { guestOnly: true, title: "회원가입" },
    },
    {
      path: "/",
      name: "home",
      component: () => import("@/views/HomeView.vue"),
      meta: { requiresAuth: true, title: "마음 쉼터" },
    },
    {
      path: "/boards/:type(anonymous|general)",
      name: "boards",
      component: () => import("@/views/BoardsView.vue"),
      meta: { requiresAuth: true, title: "이야기 마당" },
    },
    {
      path: "/posts/:id(\\d+)",
      name: "post",
      component: () => import("@/views/PostDetailView.vue"),
      meta: { requiresAuth: true, title: "게시글" },
    },
    {
      path: "/emotion",
      alias: "/send",
      name: "emotion",
      component: () => import("@/views/EmotionView.vue"),
      meta: { requiresAuth: true, title: "마음 보내기" },
    },
    {
      path: "/emotion-list",
      alias: "/mailbox",
      name: "emotion-list",
      component: () => import("@/views/EmotionListView.vue"),
      meta: { requiresAuth: true, title: "마음 보관함" },
    },
    {
      path: "/emotions/:id(\\d+)",
      name: "emotion-detail",
      component: () => import("@/views/EmotionDiscussionView.vue"),
      meta: { requiresAuth: true, title: "마음 이야기" },
    },
    {
      path: "/emotion-history/:id(\\d+)",
      name: "legacy-history",
      component: () => import("@/views/LegacyHistoryView.vue"),
      meta: { requiresAuth: true, title: "이전 감정 기록" },
    },
    {
      path: "/chats",
      name: "chats",
      component: () => import("@/views/ChatsView.vue"),
      meta: { requiresAuth: true, title: "작은 대화" },
    },
    {
      path: "/chats/:id(\\d+)",
      name: "chat",
      component: () => import("@/views/ChatRoomView.vue"),
      meta: { requiresAuth: true, title: "1:1 대화" },
    },
    {
      path: "/me",
      name: "me",
      component: () => import("@/views/MyPageView.vue"),
      meta: { requiresAuth: true, title: "나의 공간" },
    },
    {
      path: "/admin",
      name: "admin",
      component: () => import("@/views/AdminDashboardView.vue"),
      meta: { requiresAuth: true, requiresAdmin: true, title: "관리자 대시보드" },
    },
    {
      path: "/admin/reports/:id(\\d+)/target",
      name: "admin-report-target",
      component: () => import("@/views/AdminReportTargetView.vue"),
      meta: { requiresAuth: true, requiresAdmin: true, title: "신고 대상" },
    },
    {
      path: "/settings",
      name: "settings",
      component: () => import("@/views/SettingsView.vue"),
      meta: { requiresAuth: true, title: "수신 설정" },
    },
    {
      path: "/subscriptions",
      name: "subscriptions",
      component: () => import("@/views/SubscriptionView.vue"),
      meta: { requiresAuth: true, title: "구독 관리" },
    },
    {
      path: "/profile/:userId",
      name: "public-profile",
      component: () => import("@/views/PublicProfileView.vue"),
      meta: { title: "공개 프로필" },
    },
    {
      path: "/:pathMatch(.*)*",
      component: () => import("@/views/NotFoundView.vue"),
      meta: { title: "길을 찾지 못했어요" },
    },
  ],
});
router.beforeEach(async (to) => {
  const session = useSessionStore();
  await session.bootstrap();
  if (to.meta.requiresAuth && !session.authenticated)
    return { name: "login", query: { redirect: to.fullPath } };
  if (to.meta.requiresAdmin && !session.isAdmin) return { name: "home" };
  if (to.meta.guestOnly && session.authenticated) return { name: "home" };
});
router.afterEach((to) => {
  document.title = `${String(to.meta.title || "마음 쉼터")} · 하라후`;
});
export default router;
