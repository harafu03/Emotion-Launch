<script setup lang="ts">
import { onMounted } from "vue";
import { boardsApi, emotionsApi } from "@/api";
import { useSessionStore } from "@/stores/session";
import { dateTime } from "@/lib/format";
import LetterIllustration from "@/components/LetterIllustration.vue";
import PageHeader from "@/components/PageHeader.vue";
import StatePanel from "@/components/StatePanel.vue";
import { useResource } from "@/composables/useResource";

const session = useSessionStore();
const { data, loading, error, load } =
  useResource<Awaited<ReturnType<typeof fetchHome>>>();
async function fetchHome() {
  const [posts, received] = await Promise.all([
    boardsApi.list("anonymous"),
    emotionsApi.list("received"),
  ]);
  return { posts, received };
}
function refresh() {
  return load(fetchHome);
}
onMounted(refresh);
</script>
<template>
  <PageHeader
    eyebrow="YOUR LITTLE SANCTUARY"
    :title="`${session.displayName}님, 오늘은 어떤 하루였나요?`"
    description="괜찮은 날도, 조금 지친 날도. 이곳에서는 있는 그대로 괜찮아요."
  />
  <section class="hero-letter">
    <div>
      <span class="tag">마음을 전하는 가장 다정한 방법</span>
      <h2 class="mt-5">마음 한 조각,<br />누군가에게 닿을 수 있도록.</h2>
      <p class="muted mt-4">
        지금 느끼는 감정을 편지에 담아 보내보세요.<br />함께 접속한 누군가가
        당신의 이야기를 들어줄 거예요.
      </p>
      <RouterLink class="btn btn-primary mt-6" to="/emotion"
        >오늘의 마음 보내기 ↗</RouterLink
      >
    </div>
    <LetterIllustration />
  </section>
  <StatePanel :loading="loading" :error="error" @retry="refresh"
    >
<div class="dashboard-grid mt-6">
      <section class="card">
        <div class="flex justify-between items-center gap-3">
          <h2 class="card-title">도착한 마음</h2>
          <RouterLink class="text-link" to="/emotion-list">보관함 →</RouterLink>
        </div>
        <StatePanel :empty="!data?.received.items.length" compact
          >
<RouterLink
            v-for="item in data?.received.items.slice(0, 3)"
            :key="item.id"
            :to="`/emotions/${item.id}`"
            class="story-row"
            ><span class="tag peach">{{
              item.status === "read" ? "읽은 마음" : "새로운 마음"
            }}</span>
            <h3 class="mt-3 font-bold">{{ item.title }}</h3>
            <p class="muted text-xs mt-2">
              {{ dateTime(item.createdAt) }}
            </p></RouterLink
          >
</StatePanel
        >
      </section>
      <section class="card">
        <div class="flex justify-between items-center gap-3">
          <h2 class="card-title">이름 없이 나누는 이야기</h2>
          <RouterLink class="text-link" to="/boards/anonymous"
            >더 보기 →</RouterLink
          >
        </div>
        <StatePanel :empty="!data?.posts.items.length" compact
          >
<RouterLink
            v-for="item in data?.posts.items.slice(0, 4)"
            :key="item.id"
            :to="`/posts/${item.id}`"
            class="story-row"
            ><h3 class="font-bold">{{ item.title }}</h3>
            <p class="muted line-clamp-1 mt-2">{{ item.content }}</p>
            <small class="muted"
              >익명 · {{ dateTime(item.createdAt) }}</small
            ></RouterLink
          >
</StatePanel
        >
      </section>
    </div>
</StatePanel
  >
</template>
