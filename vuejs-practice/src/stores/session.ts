import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { authApi, settingsApi } from "@/api";
import {
  acceptSession,
  clearSession,
  errorMessage,
  onSession,
  refreshSession,
} from "@/api/client";
import type { AuthResponse, PublicUser, Settings } from "@/api/types";
export const useSessionStore = defineStore("session", () => {
  const user = ref<PublicUser | null>(null);
  const role = ref<AuthResponse["user"]["role"] | null>(null);
  const token = ref<string | null>(null);
  const settings = ref<Settings | null>(null);
  const initialized = ref(false);
  const bootstrapError = ref("");
  let initializing: Promise<void> | null = null;
  const authenticated = computed(() => !!user.value && !!token.value);
  const isAdmin = computed(() => authenticated.value && role.value === "admin");
  const displayName = computed(() => settings.value?.nickname || "마음 여행자");
  onSession((value) => {
    if (user.value?.userId !== value?.user.userId) settings.value = null;
    user.value = value?.user ?? null;
    role.value = value?.user.role ?? null;
    token.value = value?.accessToken ?? null;
    if (!value) settings.value = null;
  });
  async function loadSettings() {
    const id = user.value?.userId;
    const result = await settingsApi.get();
    if (user.value?.userId === id && authenticated.value)
      settings.value = result;
  }
  async function bootstrap() {
    if (initialized.value) return;
    if (initializing) return initializing;
    initializing = (async () => {
      localStorage.removeItem("accessToken"); // Remove credentials left by the older frontend.
      if (localStorage.getItem("harafu:loggedOut") !== "1") {
        try {
          await refreshSession();
        } catch (error) {
          if (!(
            error instanceof Error &&
            "status" in error &&
            error.status === 401
          ))
            bootstrapError.value = errorMessage(error);
        }
      }
      initialized.value = true;
    })().finally(() => {
      initializing = null;
    });
    return initializing;
  }
  async function login(identifier: string, password: string) {
    acceptSession(await authApi.login(identifier, password));
    bootstrapError.value = "";
    await loadSettings().catch(() => undefined);
  }
  async function logout() {
    try {
      await authApi.logout();
    } finally {
      clearSession(true);
    }
  }
  function deleted() {
    clearSession(true);
  }
  return {
    user,
    token,
    settings,
    initialized,
    authenticated,
    isAdmin,
    displayName,
    bootstrapError,
    bootstrap,
    login,
    logout,
    loadSettings,
    deleted,
  };
});
