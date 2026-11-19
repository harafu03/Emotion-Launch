<script setup lang="ts">
import { submitOnEnter } from "@/lib/forms";
import { onMounted, ref } from "vue";
import { boardsApi, emotionsApi, chatsApi } from "@/api";
import type { Comment, Page } from "@/api/types";
import { errorMessage } from "@/api/client";
import { useResource } from "@/composables/useResource";
import { useUiStore } from "@/stores/ui";
import { useRouter } from "vue-router";
import { dateTime } from "@/lib/format";
import StatePanel from "./StatePanel.vue";
import PaginationBar from "./PaginationBar.vue";
const props = defineProps<{
  id: number;
  kind: "board" | "emotion";
  canInvite?: boolean;
}>();
const ui = useUiStore();
const router = useRouter();
const api = props.kind === "board" ? boardsApi : emotionsApi;
const { data, loading, error, load } = useResource<Page<Comment>>();
const page = ref(1);
const content = ref("");
const replyId = ref<number>();
const busy = ref(false);
const actionError = ref("");
const editing = ref<number>();
const editContent = ref("");
function refresh() {
  return load(() => api.comments(props.id, page.value));
}
onMounted(refresh);
async function act(work: () => Promise<unknown>) {
  if (busy.value) return;
  busy.value = true;
  actionError.value = "";
  try {
    await work();
    await refresh();
  } catch (e) {
    actionError.value = errorMessage(e);
  } finally {
    busy.value = false;
  }
}
async function send() {
  await act(async () => {
    if (props.kind === "emotion")
      await emotionsApi.comment(props.id, content.value, replyId.value);
    else await boardsApi.comment(props.id, content.value);
    content.value = "";
    replyId.value = undefined;
  });
}
async function remove(c: Comment) {
  if (
    await ui.confirm(
      "댓글을 지울까요?",
      "작성한 댓글을 삭제합니다.",
      "삭제",
      true,
    )
  )
    await act(() => api.deleteComment(props.id, c.id));
}
async function invite(c: Comment) {
  if (
    !(await ui.confirm(
      "조금 더 이야기해 볼까요?",
      "상대방이 수락하면 둘만의 대화를 시작할 수 있어요.",
      "대화 신청",
    ))
  )
    return;
  await act(async () => {
    const room = await chatsApi.request(props.id, c.id);
    await router.push(`/chats/${room.id}`);
  });
}
</script>
<template>
  <section class="card mt-6">
    <h2 class="card-title">
      {{ kind === "emotion" ? "마음을 나누는 토론" : "함께 나눈 댓글" }}
      <span class="muted">{{ data?.total ?? "" }}</span>
    </h2>
    <p v-if="actionError" class="error-text mt-4" role="alert">
      {{ actionError }}
    </p>
    <StatePanel
      :loading="loading"
      :error="error"
      :empty="data?.items.length === 0"
      title="첫 번째 다정함을 남겨주세요."
      @retry="refresh"
    >
      <article
        v-for="c in data?.items"
        :key="c.id"
        class="story-row"
        :class="{ 'reply-row': c.parentId }"
      >
        <p class="muted text-xs">
          {{ c.authorName }} <span v-if="c.isMine">· 나</span> ·
          {{ dateTime(c.createdAt) }}
          <span v-if="c.parentId">· #{{ c.parentId }}에 답글</span>
        </p>
        <form
          v-if="editing === c.id"
          class="grid gap-3 mt-3"
          @submit.prevent="
            act(async () => {
              await api.editComment(id, c.id, editContent);
              editing = undefined;
            })
          "
        >
          <textarea
            v-model.trim="editContent"
            required
            maxlength="10000"
            @keydown.enter="submitOnEnter"></textarea>
          <div class="flex gap-2">
            <button class="btn btn-primary" :disabled="busy">수정</button
            ><button
              type="button"
              class="btn btn-quiet"
              @click="editing = undefined"
            >
              취소
            </button>
          </div>
        </form>
        <p v-else class="body-text mt-3">
          {{ c.deleted ? "삭제된 댓글이에요." : c.content }}
        </p>
        <div v-if="!c.deleted" class="flex gap-4 flex-wrap mt-2">
          <template v-if="c.isMine">
            <button
              class="text-link"
              @click="
                editing = c.id;
                editContent = c.content ?? '';
              "
            >
              수정</button
            ><button class="text-link" :disabled="busy" @click="remove(c)">
              삭제
            </button> </template
          ><template v-else>
            <button
              class="text-link"
              @click="
                ui.report = {
                  type: kind === 'emotion' ? 'comment' : 'board_comment',
                  id: c.id,
                }
              "
            >
              신고</button
            ><button
              v-if="canInvite"
              class="text-link"
              :disabled="busy"
              @click="invite(c)"
            >
              1:1 대화 신청
            </button> </template
          ><button
            v-if="kind === 'emotion'"
            class="text-link"
            @click="replyId = c.id"
          >
            답글
          </button>
        </div>
      </article> </StatePanel
    ><PaginationBar
      v-if="data"
      :page="page"
      :total-pages="data.totalPages"
      :total="data.total"
      @change="
        page = $event;
        refresh();
      "
    />
    <form class="grid gap-3 mt-5" @submit.prevent="send">
      <p v-if="replyId" class="muted">
        #{{ replyId }} 댓글에 답글
        <button type="button" class="text-link" @click="replyId = undefined">
          취소
        </button>
      </p>
      <label class="field"
        >다정한 한마디<textarea
          v-model.trim="content"
          required
          maxlength="10000"
          rows="3"
          placeholder="서로의 마음을 존중하며 이야기해 주세요."
          @keydown.enter="submitOnEnter"></textarea></label
      ><button
        type="submit"
        class="btn btn-primary justify-self-end"
        :disabled="busy || !content"
      >
        {{ busy ? "처리 중…" : "댓글 남기기" }}
      </button>
    </form>
  </section>
</template>
