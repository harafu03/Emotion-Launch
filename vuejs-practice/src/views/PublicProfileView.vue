<script setup lang="ts">
import { watch } from "vue";
import { useRoute } from "vue-router";
import { settingsApi } from "@/api";
import { safeImage } from "@/lib/format";
import PageHeader from "@/components/PageHeader.vue";
import StatePanel from "@/components/StatePanel.vue";
import { useResource } from "@/composables/useResource";

const route = useRoute();
const { data, loading, error, load } =
  useResource<Awaited<ReturnType<typeof settingsApi.profile>>>();
function refresh() {
  return load(() => settingsApi.profile(String(route.params.userId)));
}
watch(() => route.params.userId, refresh, { immediate: true });
</script>
<template>
  <PageHeader title="마음 여행자의 프로필" />
  <section class="card">
    <StatePanel :loading="loading" :error="error" @retry="refresh"
      >
<template v-if="data"
        >
<img
          v-if="safeImage(data.profile_image_url)"
          class="profile-avatar"
          :src="safeImage(data.profile_image_url)"
          referrerpolicy="no-referrer"
          alt="공개 프로필 이미지"
        />
        <h2 class="card-title mt-5">{{ data.nickname || "마음 여행자" }}</h2>
        <p class="muted mt-3">공개하기로 한 작은 모습이에요.</p>
</template
      >
</StatePanel
    ><RouterLink class="text-link mt-5" to="/">마음 쉼터로 →</RouterLink>
  </section>
</template>
