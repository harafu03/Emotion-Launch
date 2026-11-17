// @vitest-environment node
import { createPinia, setActivePinia } from "pinia";
import { expect, it, vi } from "vitest";
import { acceptSession, clearSession } from "@/api/client";
import { useSessionStore } from "./session";
import type { Settings } from "@/api/types";
it("clears the previous account settings when a tab receives a different login", () => {
  setActivePinia(createPinia());
  vi.stubGlobal("localStorage", { removeItem: vi.fn() });
  try {
    const store = useSessionStore();
    const session = {
      accessToken: "a",
      tokenType: "Bearer" as const,
      expiresIn: 900,
      user: {
        userId: "a",
        email: "a@example.com",
        phoneNumber: "",
        createdAt: "",
        updatedAt: "",
      },
    };
    acceptSession(session);
    store.settings = { nickname: "private nickname" } as Settings;
    acceptSession({
      ...session,
      accessToken: "b",
      user: { ...session.user, userId: "b" },
    });
    expect(store.settings).toBeNull();
    expect(store.user?.userId).toBe("b");
  } finally {
    clearSession();
    vi.unstubAllGlobals();
  }
});
