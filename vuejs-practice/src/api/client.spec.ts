// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  acceptSession,
  api,
  clearSession,
  getAccessToken,
  refreshSession,
} from "./client";
import type { AuthResponse } from "./types";
import { adminApi } from "./admin";
const session: AuthResponse = {
  accessToken: "old-token",
  tokenType: "Bearer",
  expiresIn: 900,
  user: {
    userId: "tester",
    email: "tester@example.com",
    role: "user" as const,
    phoneNumber: "01012345678",
    createdAt: "",
    updatedAt: "",
  },
};
beforeEach(() => {
  const values = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  });
});
afterEach(() => {
  clearSession();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("admin reports request cancellation", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(AbortSignal, "any").mockImplementation(() => {
      throw new TypeError("AbortSignal.any is not a function");
    });
    vi.spyOn(AbortSignal, "timeout").mockImplementation(() => {
      throw new TypeError("AbortSignal.timeout is not a function");
    });
    vi.stubGlobal("fetch", vi.fn((_url: string, { signal }: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        signal?.addEventListener("abort", () => reject(signal.reason), { once: true });
      }),
    ));
  });

  it("cancels the request when the caller leaves the page", async () => {
    const controller = new AbortController();
    const request = adminApi.list("reports", 1, controller.signal);
    const result = expect(request).rejects.toMatchObject({ name: "AbortError" });
    controller.abort();
    await result;
    expect(vi.getTimerCount()).toBe(0);
  });

  it("times out without canceling the caller's signal", async () => {
    const controller = new AbortController();
    const request = adminApi.list("reports", 1, controller.signal);
    const result = expect(request).rejects.toMatchObject({ status: 0 });
    await vi.advanceTimersByTimeAsync(15000);
    await result;
    expect(controller.signal.aborted).toBe(false);
  });
});
describe("real API client authentication behavior", () => {
  it("adds an in-memory token and encodes request bodies as JSON", async () => {
    acceptSession(session);
    const fetcher = vi.fn().mockResolvedValue(Response.json({ ok: true }));
    vi.stubGlobal("fetch", fetcher);
    await api("/example", {
      method: "POST",
      body: JSON.stringify({ content: "hello" }),
    });
    const options = fetcher.mock.calls[0]![1] as RequestInit;
    expect(new Headers(options.headers).get("Authorization")).toBe(
      "Bearer old-token",
    );
    expect(new Headers(options.headers).get("Content-Type")).toBe(
      "application/json",
    );
    expect(localStorage.getItem("accessToken")).toBeNull();
  });
  it("shares one refresh request between concurrent unauthorized calls", async () => {
    acceptSession(session);
    const fresh = { ...session, accessToken: "new-token" };
    let refreshes = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, options: RequestInit) => {
        if (url.endsWith("/users/refresh")) {
          refreshes++;
          return Response.json(fresh);
        }
        return new Headers(options.headers).get("Authorization") ===
          "Bearer new-token"
          ? Response.json({ ok: true })
          : Response.json({ message: "expired" }, { status: 401 });
      }),
    );
    await Promise.all([api("/a"), api("/b")]);
    expect(refreshes).toBe(1);
    expect(getAccessToken()).toBe("new-token");
  });
  it("clears credentials when refresh is revoked and exposes the error", async () => {
    acceptSession(session);
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          Response.json({ message: "다시 로그인해 주세요." }, { status: 401 }),
        ),
    );
    await expect(api("/private")).rejects.toMatchObject({ status: 401 });
    expect(getAccessToken()).toBeNull();
  });
  it("exposes validation messages and does not refresh a public login failure", async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(
        Response.json(
          { message: ["이메일 확인", "비밀번호 확인"] },
          { status: 400 },
        ),
      );
    vi.stubGlobal("fetch", fetcher);
    await expect(api("/users/login", {}, false)).rejects.toThrow(
      "이메일 확인 비밀번호 확인",
    );
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("reports network failures with a readable error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("network")));
    await expect(api("/private")).rejects.toMatchObject({ status: 0 });
  });
});

it("does not replace a newer login with an older in-flight refresh", async () => {
  acceptSession(session);
  let finish!: (value: Response) => void;
  vi.stubGlobal(
    "fetch",
    vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          finish = resolve;
        }),
    ),
  );
  const refreshing = refreshSession();
  const loggedIn = { ...session, accessToken: "new-login-token" };
  acceptSession(loggedIn);
  finish(Response.json({ ...session, accessToken: "stale-refresh-token" }));
  await expect(refreshing).rejects.toMatchObject({ status: 401 });
  expect(getAccessToken()).toBe("new-login-token");
});

it.each([200, 401])(
  "discards a previous account response (%s) without retrying under another account",
  async (status) => {
    acceptSession(session);
    let finish!: (value: Response) => void;
    const fetcher = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          finish = resolve;
        }),
    );
    vi.stubGlobal("fetch", fetcher);
    const request = api("/boards", {
      method: "POST",
      body: JSON.stringify({ title: "old account draft" }),
    });
    acceptSession({
      ...session,
      accessToken: "other-token",
      user: { ...session.user, userId: "other-user" },
    });
    finish(Response.json({ privateData: "old account" }, { status }));
    await expect(request).rejects.toMatchObject({ status: 401 });
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(getAccessToken()).toBe("other-token");
  },
);

it("discards a previous account body when the account changes during response decoding", async () => {
  acceptSession(session);
  let finish!: (value: unknown) => void;
  const decode = vi.fn(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({ status: 200, ok: true, json: decode }),
  );
  const request = api("/users/me");
  await vi.waitFor(() => expect(decode).toHaveBeenCalledTimes(1));
  acceptSession({
    ...session,
    accessToken: "other-token",
    user: { ...session.user, userId: "other" },
  });
  finish({ email: "previous@example.com" });
  await expect(request).rejects.toMatchObject({ status: 401 });
});
