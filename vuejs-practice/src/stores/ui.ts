import { defineStore } from "pinia";
import { ref, shallowRef } from "vue";
import type { ReportTarget } from "@/api/types";
export const useUiStore = defineStore("ui", () => {
  const toasts = ref<
    {
      id: number;
      text: string;
      to?: string;
      tone: "success" | "error" | "info";
    }[]
  >([]);
  let sequence = 0;
  function toast(
    text: string,
    tone: "success" | "error" | "info" = "success",
    to?: string,
  ) {
    const id = ++sequence;
    toasts.value.push({ id, text, tone, to });
    if (toasts.value.length > 4) toasts.value.shift();
    window.setTimeout(() => dismiss(id), 6000);
  }
  function dismiss(id: number) {
    toasts.value = toasts.value.filter((t) => t.id !== id);
  }
  const confirmation = shallowRef<{
    title: string;
    text: string;
    label: string;
    danger: boolean;
  } | null>(null);
  let resolveConfirm: ((value: boolean) => void) | null = null;
  function confirm(
    title: string,
    text: string,
    label = "확인",
    danger = false,
  ): Promise<boolean> {
    resolveConfirm?.(false);
    confirmation.value = { title, text, label, danger };
    return new Promise((resolve) => {
      resolveConfirm = resolve;
    });
  }
  function answer(value: boolean) {
    confirmation.value = null;
    resolveConfirm?.(value);
    resolveConfirm = null;
  }
  const report = shallowRef<{ type: ReportTarget; id: number | string } | null>(
    null,
  );
  function reset() {
    toasts.value = [];
    report.value = null;
    answer(false);
  }
  return {
    reset,
    toasts,
    toast,
    dismiss,
    confirmation,
    confirm,
    answer,
    report,
  };
});
