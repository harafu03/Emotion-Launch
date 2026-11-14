import { createRouter, createWebHistory } from "vue-router";
import HomeView from "../views/HomeView.vue";
import AuthView from "../views/AuthView.vue";

const routes = [
  {
    path: "/",
    name: "home",
    component: HomeView,
    meta: { requiresAuth: true },
  },
  {
    path: "/login",
    name: "login",
    component: AuthView,
    meta: { guestOnly: true },
  },
  {
    path: "/register",
    name: "register",
    component: AuthView,
    meta: { guestOnly: true },
  },
  {
    path: "/emotion",
    name: "emotion",
    component: () => import("../views/EmotionView.vue"),
    meta: { requiresAuth: true },
  },
  {
    path: "/emotion-list",
    name: "emotion-list",
    component: () => import("../views/EmotionListView.vue"),
    meta: { requiresAuth: true },
  },
  {
    path: "/emotion-history/:id",
    name: "emotion-history",
    component: () => import("../views/EmotionDiscussionView.vue"),
    meta: { requiresAuth: true },
  },
];

const router = createRouter({
  history: createWebHistory(process.env.BASE_URL),
  routes,
});

router.beforeEach((to) => {
  const isAuthenticated = Boolean(window.localStorage.getItem("accessToken"));

  if (to.meta.requiresAuth && !isAuthenticated) {
    return {
      name: "login",
      query: { redirect: to.fullPath },
    };
  }

  if (to.meta.guestOnly && isAuthenticated) {
    return { name: "home" };
  }
});

export default router;
