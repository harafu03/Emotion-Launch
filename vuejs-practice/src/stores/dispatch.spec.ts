// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { emotionsApi } from "@/api";
import { ApiError } from "@/api/client";
import { useDispatchStore } from "./dispatch";
import type { FireResult } from "@/api/types";
vi.mock("@/api", () => ({
  emotionsApi: { fire: vi.fn() },
  subscriptionApi: {},
}));
const result: FireResult = {
  dispatchId: 1,
  emotionId: 1,
  status: "completed",
  requestedCount: 1,
  deliveredCount: 1,
  failedCount: 0,
  pendingCount: 0,
  failureReasons: [],
  nextAvailableAt: null,
};
beforeEach(() => {
  setActivePinia(createPinia());
  vi.mocked(emotionsApi.fire).mockReset();
});
it("retries an uncertain send with the same request ID and preserves the draft", async () => {
  const store = useDispatchStore();
  vi.mocked(emotionsApi.fire)
    .mockRejectedValueOnce(new ApiError(0, "network"))
    .mockResolvedValueOnce(result);
  await store.send("제목", "본문", 1);
  expect(store.pending?.content).toBe("본문");
  await store.send("제목", "본문", 1);
  expect(vi.mocked(emotionsApi.fire).mock.calls[0]![0].requestId).toBe(
    vi.mocked(emotionsApi.fire).mock.calls[1]![0].requestId,
  );
  expect(store.pending).toBeNull();
});
it("does not overwrite another session with an old send response", async () => {
  const store = useDispatchStore();
  let finish!: (value: FireResult) => void;
  vi.mocked(emotionsApi.fire).mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const send = store.send("제목", "본문", 1);
  store.reset();
  finish(result);
  await send;
  expect(store.result).toBeNull();
  expect(store.pending).toBeNull();
  expect(store.busy).toBe(false);
});
it("rejects changing an uncertain request body without sending again", async () => {
  const store = useDispatchStore();
  vi.mocked(emotionsApi.fire).mockRejectedValueOnce(new ApiError(0, "network"));
  await store.send("제목", "본문", 1);
  await store.send("다른 제목", "본문", 1);
  expect(emotionsApi.fire).toHaveBeenCalledTimes(1);
  expect(store.pending?.title).toBe("제목");
  expect(store.error).toContain("같은 편지");
});
