<script setup lang="ts">
import { onMounted } from "vue";
import { useRoute, useRouter } from "vue-router";
import { api } from "@/api/client";
import PageHeader from "@/components/PageHeader.vue";
import StatePanel from "@/components/StatePanel.vue";
import { useResource } from "@/composables/useResource";

const route = useRoute();
const router = useRouter();
const { data, loading, error, load } = useResource<{
  history: { title: string; content: string; emotionId?: number };
  emotionId?: number;
}>();
async function refresh() {
  await load(() => api(`/emotion-history/${route.params.id}`));
  const id = data.value?.emotionId ?? data.value?.history?.emotionId;
  if (id) await router.replace(`/emotions/${id}`);
}
onMounted(refresh);
</script>
<template>
  <PageHeader title="이전 감정 기록" /><StatePanel
    :loading="loading"
    :error="error"
    @retry="refresh"
    >
<article v-if="data?.history" class="card">
      <h2 class="card-title">{{ data.history.title }}</h2>
      <p class="body-text mt-4">{{ data.history.content }}</p>
      <RouterLink class="text-link mt-5" to="/emotion-list"
        >마음 보관함으로 →</RouterLink
      >
    </article>
</StatePanel
  >
</template>
