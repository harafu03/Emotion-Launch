<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { boardsApi } from "@/api";
import type { BoardType, Page, Post } from "@/api/types";
import { dateTime } from "@/lib/format";
import PostEditor from "@/components/PostEditor.vue";
import PaginationBar from "@/components/PaginationBar.vue";
import PageHeader from "@/components/PageHeader.vue";
import StatePanel from "@/components/StatePanel.vue";
import { useResource } from "@/composables/useResource";

const route = useRoute();
const router = useRouter();
const type = computed(() => route.params.type as BoardType);
const resource = useResource<Page<Post>>();
const page = ref(1);
const search = ref("");
const editor = ref(false);
const { data, loading, error } = resource;
function load() {
  return resource.load(() =>
    boardsApi.list(type.value, page.value, search.value),
  );
}
function find() {
  page.value = 1;
  void load();
}
watch(
  () => route.params.type,
  () => {
    page.value = 1;
    search.value = "";
    void load();
  },
  { immediate: true },
);
function saved(post: Post) {
  editor.value = false;
  void router.push(`/posts/${post.id}`);
}
</script>
<template>
  <PageHeader
    eyebrow="OUR STORIES"
    :title="type === 'anonymous' ? '익명 이야기' : '일상 이야기'"
    :description="
      type === 'anonymous'
        ? '이름은 내려놓고, 마음만 나눠요.'
        : '나의 이름으로 소소한 하루를 나눠요.'
    "
    >
<button class="btn btn-primary" @click="editor = true">
      이야기 쓰기 ＋
    </button>
</PageHeader
  >
  <div class="tabs mb-5">
    <RouterLink class="btn" to="/boards/anonymous">익명</RouterLink
    ><RouterLink class="btn" to="/boards/general">일상</RouterLink>
  </div>
  <form class="flex gap-3 mb-5" role="search" @submit.prevent="find">
    <input
      v-model.trim="search"
      aria-label="게시글 검색"
      placeholder="어떤 이야기를 찾고 있나요?"
      maxlength="100"
    /><button class="btn btn-secondary">검색</button>
  </form>
  <section class="card">
    <StatePanel
      :loading="loading"
      :error="error"
      :empty="data?.items.length === 0"
      @retry="load"
      >
<div class="story-list">
        <RouterLink
          v-for="post in data?.items"
          :key="post.id"
          :to="`/posts/${post.id}`"
          class="story-row"
          ><span :class="['tag', { peach: type === 'general' }]">{{
            type === "anonymous" ? "익명" : "일상"
          }}</span>
          <h2 class="mt-3 font-bold">{{ post.title }}</h2>
          <p class="muted line-clamp-2 mt-2">{{ post.content }}</p>
          <p class="muted text-xs mt-3">
            {{ post.authorName }} · {{ dateTime(post.createdAt) }}
            <span v-if="post.isMine">· 내가 쓴 글</span>
          </p></RouterLink
        >
      </div>
</StatePanel
    >
  </section>
  <PaginationBar
    v-if="data"
    :page="page"
    :total-pages="data.totalPages"
    :total="data.total"
    @change="
      page = $event;
      load();
    "
  /><PostEditor
    v-if="editor"
    :type="type"
    @close="editor = false"
    @saved="saved"
  />
</template>
