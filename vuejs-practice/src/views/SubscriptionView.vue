<script setup lang="ts">
import { onMounted } from "vue";
import { subscriptionApi } from "@/api";
import { planName, dateTime } from "@/lib/format";
import PageHeader from "@/components/PageHeader.vue";
import StatePanel from "@/components/StatePanel.vue";
import { useResource } from "@/composables/useResource";

const { data, loading, error, load } =
  useResource<Awaited<ReturnType<typeof subscriptionApi.get>>>();
function refresh() {
  return load(subscriptionApi.get);
}
onMounted(refresh);
</script>
<template>
  <PageHeader
    title="마음을 나누는 속도"
    description="조금 더 많은 사람에게 마음을 전할 수 있어요."
  /><StatePanel :loading="loading" :error="error" @retry="refresh"
    >
<p v-if="data" class="success-text mb-5">
      현재 {{ planName[data.plan] }} · 최대 {{ data.maxRecipients }}명 ·
      {{ data.cooldownSeconds / 60 }}분 간격
      <span v-if="data.endsAt">· {{ dateTime(data.endsAt) }}까지</span>
    </p>
    <div class="mail-grid">
      <section
        v-for="plan in [
          { name: '무료', count: 10, minutes: 15 },
          { name: '프리미엄', count: 25, minutes: 5 },
          { name: '프리미엄 플러스', count: 50, minutes: 2 },
        ]"
        :key="plan.name"
        class="card"
      >
        <h2 class="card-title">{{ plan.name }}</h2>
        <p class="temperature-value mt-5">
          {{ plan.count }}<small class="muted">명</small>
        </p>
        <p class="muted mt-3">{{ plan.minutes }}분마다 마음을 전해요.</p>
      </section>
    </div>
    <p class="muted mt-6">
      현재 앱에서는 구독 정보를 확인할 수 있어요. 결제 서비스가 연결되면 가입
      기능을 안내해 드릴게요.
    </p>
</StatePanel
  >
</template>
