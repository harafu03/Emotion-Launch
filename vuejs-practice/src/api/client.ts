import type { AuthResponse } from "./types";
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public detail: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = "ApiError";
  }
}
let current: AuthResponse | null = null;
let refreshInFlight: Promise<AuthResponse> | null = null;
let epoch = 0;
let identityEpoch = 0;
const listeners = new Set<(value: AuthResponse | null) => void>();
const channel =
  typeof BroadcastChannel !== "undefined"
    ? new BroadcastChannel("harafu-session")
    : null;
export const getAccessToken = () => current?.accessToken ?? null;
export function onSession(listener: (value: AuthResponse | null) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function notify(value: AuthResponse | null, broadcast: boolean) {
  if (current?.user.userId !== value?.user.userId) identityEpoch++;
  current = value;
  for (const listener of listeners) listener(value);
  if (broadcast) channel?.postMessage({ kind: "session", value });
}
export function acceptSession(value: AuthResponse) {
  epoch++;
  localStorage.removeItem("harafu:loggedOut");
  notify(value, true);
}
export function clearSession(explicit = false) {
  epoch++;
  if (explicit) localStorage.setItem("harafu:loggedOut", "1");
  notify(null, true);
}
channel?.addEventListener("message", (event: MessageEvent) => {
  if (event.data?.kind !== "session") return;
  epoch++;
  notify(event.data.value as AuthResponse | null, false);
});
if (typeof window !== "undefined")
  window.addEventListener("storage", (event) => {
    if (event.key === "harafu:loggedOut" && event.newValue === "1") {
      epoch++;
      notify(null, false);
    }
  });
export async function readResponse<T>(response: Response): Promise<T> {
  const body = (await response.json().catch(() => ({}))) as Record<
    string,
    unknown
  >;
  if (!response.ok) {
    const message = Array.isArray(body.message)
      ? body.message.join(" ")
      : typeof body.message === "string"
        ? body.message
        : response.status === 404
          ? "찾을 수 없거나 접근할 수 없는 정보예요."
          : "요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.";
    throw new ApiError(response.status, message, body);
  }
  return body as T;
}
async function fetchSafe(
  path: string,
  options: RequestInit,
): Promise<Response> {
  const controller = new AbortController();
  const callerSignal = options.signal;
  const cancel = () => controller.abort();
  if (callerSignal?.aborted) cancel();
  else callerSignal?.addEventListener("abort", cancel, { once: true });
  const timeout = setTimeout(cancel, 15000);
  try {
    return await fetch(`/api${path}`, {
      credentials: "same-origin",
      ...options,
      signal: controller.signal,
    });
  } catch (error) {
    if (callerSignal?.aborted) throw error;
    throw new ApiError(
      0,
      "서버에 연결하지 못했어요. 연결 상태를 확인하고 다시 시도해 주세요.",
    );
  } finally {
    clearTimeout(timeout);
    callerSignal?.removeEventListener("abort", cancel);
  }
}
export async function refreshSession(): Promise<AuthResponse> {
  if (refreshInFlight) return refreshInFlight;
  const oldToken = getAccessToken();
  const startedAt = epoch;
  const work = async () => {
    if (current && getAccessToken() !== oldToken) return current;
    if (epoch !== startedAt)
      throw new ApiError(401, "로그인 상태가 변경되었어요.");
    try {
      const result = await readResponse<AuthResponse>(
        await fetchSafe("/users/refresh", { method: "POST" }),
      );
      if (epoch !== startedAt)
        throw new ApiError(401, "로그인 상태가 변경되었어요.");
      acceptSession(result);
      return result;
    } catch (error) {
      if (
        epoch === startedAt &&
        error instanceof ApiError &&
        (error.status === 401 || error.status === 403)
      )
        clearSession();
      throw error;
    }
  };
  refreshInFlight = (
    typeof navigator !== "undefined" && navigator.locks
      ? navigator.locks.request("harafu-refresh", work)
      : work()
  ).finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}
export async function api<T>(
  path: string,
  options: RequestInit = {},
  protectedRoute = true,
): Promise<T> {
  const headers = new Headers(options.headers);
  const usedToken = getAccessToken();
  const identity = protectedRoute && current ? identityEpoch : null;
  const assertIdentity = () => {
    if (identity !== null && identity !== identityEpoch)
      throw new ApiError(401, "계정이 변경되어 이전 요청을 취소했어요.");
  };
  if (usedToken && protectedRoute)
    headers.set("Authorization", `Bearer ${usedToken}`);
  if (options.body && !headers.has("Content-Type"))
    headers.set("Content-Type", "application/json");
  let response = await fetchSafe(path, { ...options, headers });
  assertIdentity();
  if (response.status === 401 && protectedRoute) {
    const latest =
      getAccessToken() !== usedToken && current
        ? current
        : await refreshSession();
    assertIdentity();
    headers.set("Authorization", `Bearer ${latest.accessToken}`);
    response = await fetchSafe(path, { ...options, headers });
    assertIdentity();
    if (response.status === 401 && getAccessToken() === latest.accessToken)
      clearSession();
  }
  const body = await readResponse<T>(response);
  assertIdentity();
  return body;
}
export const json = (body: unknown) => JSON.stringify(body);
export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "잠시 후 다시 시도해 주세요.";
}
