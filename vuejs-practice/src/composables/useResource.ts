import { onScopeDispose, ref, shallowRef } from "vue";
import { errorMessage } from "@/api/client";
export function useResource<T>() {
  const data = shallowRef<T | null>(null);
  const loading = ref(false);
  const error = ref("");
  let version = 0;
  async function load(fetcher: () => Promise<T>, retain = false) {
    const current = ++version;
    loading.value = true;
    error.value = "";
    if (!retain) data.value = null;
    try {
      const result = await fetcher();
      if (current === version) data.value = result;
    } catch (e) {
      if (current === version) error.value = errorMessage(e);
    } finally {
      if (current === version) loading.value = false;
    }
  }
  onScopeDispose(() => {
    version++;
  });
  return { data, loading, error, load };
}
