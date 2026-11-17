<script setup lang="ts">
import { reactive, ref } from "vue";
import type { BoardType, Post } from "@/api/types";
import { boardsApi } from "@/api";
import { errorMessage } from "@/api/client";
import BaseDialog from "./BaseDialog.vue";
const props = defineProps<{ type: BoardType; post?: Post }>();
const emit = defineEmits<{ close: []; saved: [post: Post] }>();
const draft = reactive({
  title: props.post?.title ?? "",
  content: props.post?.content ?? "",
});
const busy = ref(false);
const error = ref("");
async function save() {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    const post = props.post
      ? await boardsApi.update(props.post.id, draft)
      : await boardsApi.create({ ...draft, type: props.type });
    emit("saved", post);
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <BaseDialog
    :title="post ? '이야기 다듬기' : '이야기 남기기'"
    :close-disabled="busy"
    @close="emit('close')"
    >
<span :class="['tag mt-4', { peach: type === 'general' }]">{{
      type === "anonymous"
        ? "익명 · 이름이 보이지 않아요"
        : "일상 · 아이디가 공개돼요"
    }}</span>
    <form class="grid gap-4 mt-5" @submit.prevent="save">
      <label class="field"
        >제목<input
          v-model.trim="draft.title"
          required
          maxlength="200" /></label
      ><label class="field"
        >내용<textarea
          v-model.trim="draft.content"
          required
          maxlength="10000"
          rows="7"
        ></textarea>
      </label>
      <p v-if="error" class="error-text" role="alert">{{ error }}</p>
      <button
        class="btn btn-primary"
        :disabled="busy || !draft.title || !draft.content"
      >
        {{ busy ? "저장 중…" : "이야기 저장" }}
      </button>
    </form>
</BaseDialog
  >
</template>
