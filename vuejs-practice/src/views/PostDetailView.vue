<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { boardsApi, safetyApi } from "@/api";
import type { Post } from "@/api/types";
import { errorMessage } from "@/api/client";
import { useUiStore } from "@/stores/ui";
import { dateTime } from "@/lib/format";
import PostEditor from "@/components/PostEditor.vue";
import DiscussionThread from "@/components/DiscussionThread.vue";
import PageHeader from "@/components/PageHeader.vue";
import StatePanel from "@/components/StatePanel.vue";
import { useResource } from "@/composables/useResource";

const id = Number(useRoute().params.id);
const router = useRouter();
const ui = useUiStore();
const editor = ref(false);
const actionError = ref("");
const busy = ref(false);
const { data, loading, error, load } = useResource<Post>();
function refresh() {
  return load(() => boardsApi.get(id));
}
onMounted(refresh);
async function remove() {
  if (
    !(await ui.confirm(
      "이야기를 지울까요?",
      "게시글과 댓글이 삭제됩니다.",
      "삭제",
      true,
    ))
  )
    return;
  busy.value = true;
  try {
    await boardsApi.remove(id);
    await router.push(`/boards/${data.value?.type ?? "anonymous"}`);
  } catch (e) {
    actionError.value = errorMessage(e);
  } finally {
    busy.value = false;
  }
}
async function block() {
  if (
    !data.value?.author ||
    !(await ui.confirm(
      "이 사용자를 차단할까요?",
      "서로의 게시글과 감정, 대화를 주고받을 수 없어요.",
      "차단",
      true,
    ))
  )
    return;
  try {
    await safetyApi.block(data.value.author);
    await router.push("/boards/general");
  } catch (e) {
    actionError.value = errorMessage(e);
  }
}
</script>
<template>
  <PageHeader title="함께 나누는 이야기"
    >
<RouterLink
      class="btn btn-secondary"
      :to="`/boards/${data?.type ?? 'anonymous'}`"
      >목록으로</RouterLink
    >
</PageHeader
  ><StatePanel :loading="loading" :error="error" @retry="refresh"
    >
<template v-if="data"
      >
<article class="card">
        <span :class="['tag', { peach: data.type === 'general' }]">{{
          data.type === "anonymous"
            ? "익명 이야기"
            : "일상 이야기 · 아이디 공개"
        }}</span>
        <h2 class="text-2xl font-bold mt-5">{{ data.title }}</h2>
        <p class="muted mt-3">
          {{ data.authorName }} · {{ dateTime(data.createdAt) }}
        </p>
        <p class="body-text mt-7">{{ data.content }}</p>
        <p v-if="actionError" class="error-text mt-4" role="alert">
          {{ actionError }}
        </p>
        <div class="flex flex-wrap gap-3 mt-7">
          <template v-if="data.isMine"
            >
<button class="btn btn-secondary" @click="editor = true">
              수정
</button
            ><button class="btn btn-quiet" :disabled="busy" @click="remove">
              삭제
            </button>
</template
          ><template v-else
            >
<button
              class="btn btn-quiet"
              @click="ui.report = { type: 'post', id }"
            >
              신고
</button
            ><button v-if="data.author" class="btn btn-quiet" @click="block">
              작성자 차단
            </button>
</template
          >
        </div>
      </article>
      <DiscussionThread :id="id" kind="board" /><PostEditor
        v-if="editor"
        :type="data.type"
        :post="data"
        @close="editor = false"
        @saved="
          editor = false;
          refresh();
        " />
</template
  >
</StatePanel>
</template>
