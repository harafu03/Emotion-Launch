import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { emotionsApi, subscriptionApi } from "@/api";
import { ApiError, errorMessage } from "@/api/client";
import type { FireInput, FireResult, Subscription } from "@/api/types";

export const useDispatchStore = defineStore("dispatch", () => {
  const subscription = ref<Subscription | null>(null);
  const result = ref<FireResult | null>(null);
  const pending = ref<(FireInput & { fingerprint: string }) | null>(null);
  const busy = ref(false);
  const error = ref("");
  const nextAvailableAt = ref<string | null>(null);
  const isProcessing = computed(() => result.value?.status === "processing");
  let generation = 0;
  let polling = false;

  async function load() {
    const started = generation;
    const plan = await subscriptionApi.get();
    if (started !== generation) return;
    subscription.value = plan;
    const latest = await emotionsApi.list("sent", 1);
    if (started !== generation || !latest.items[0]) return;
    const detail = await emotionsApi.get(latest.items[0].id);
    if (started !== generation || !detail.dispatchId) return;
    const previous = await emotionsApi.result(detail.dispatchId);
    if (started !== generation) return;
    nextAvailableAt.value = previous.nextAvailableAt;
    if (previous.status === "processing") result.value = previous;
  }
  async function send(title: string, content: string, recipientCount: number) {
    if (busy.value) return;
    const started = generation;
    busy.value = true;
    error.value = "";
    try {
      const fingerprint = JSON.stringify([title, content, recipientCount]);
      if (pending.value && pending.value.fingerprint !== fingerprint)
        throw new Error(
          "응답을 확인하지 못한 발사가 있어요. 같은 편지로 결과를 먼저 확인해 주세요.",
        );
      pending.value ??= {
        requestId: crypto.randomUUID(),
        fingerprint,
        title,
        content,
        recipientCount,
      };
      const response = await emotionsApi.fire({
        requestId: pending.value.requestId,
        title,
        content,
        recipientCount,
      });
      if (started !== generation) return;
      result.value = response;
      nextAvailableAt.value = response.nextAvailableAt;
      if (response.status === "completed") pending.value = null;
    } catch (e) {
      if (started !== generation) return;
      error.value = errorMessage(e);
      if (e instanceof ApiError) {
        if (typeof e.detail.nextAvailableAt === "string")
          nextAvailableAt.value = e.detail.nextAvailableAt;
        if ([400, 403, 429].includes(e.status)) pending.value = null;
      }
    } finally {
      if (started === generation) busy.value = false;
    }
  }
  async function poll() {
    if (!result.value || result.value.status !== "processing" || polling)
      return;
    const started = generation;
    polling = true;
    try {
      const response = await emotionsApi.result(result.value.dispatchId);
      if (started !== generation) return;
      result.value = response;
      nextAvailableAt.value = response.nextAvailableAt;
      if (response.status === "completed") pending.value = null;
    } catch (e) {
      if (started === generation) error.value = errorMessage(e);
    } finally {
      if (started === generation) polling = false;
    }
  }
  function reset() {
    generation++;
    polling = false;
    subscription.value = null;
    result.value = null;
    pending.value = null;
    busy.value = false;
    error.value = "";
    nextAvailableAt.value = null;
  }
  return {
    reset,
    subscription,
    result,
    pending,
    busy,
    error,
    nextAvailableAt,
    isProcessing,
    load,
    send,
    poll,
  };
});
