<script setup lang="ts">
import { submitOnEnter } from "@/lib/forms";
import { nextTick, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { chatsApi } from "@/api";
import type { Conversation, ConversationAction, Message } from "@/api/types";
import { errorMessage } from "@/api/client";
import { useRealtimeStore } from "@/stores/realtime";
import { useUiStore } from "@/stores/ui";
import { conversationLabel, dateTime } from "@/lib/format";
import PageHeader from "@/components/PageHeader.vue";
import StatePanel from "@/components/StatePanel.vue";
import { useResource } from "@/composables/useResource";

const id = Number(useRoute().params.id);
const realtime = useRealtimeStore();
const ui = useUiStore();
const content = ref("");
const busy = ref(false);
const actionError = ref("");
const messages = ref<Message[]>([]);
const page = ref(1);
const totalPages = ref(1);
const bottom = ref<HTMLElement>();
const pending = ref<{ content: string; requestId: string }>();
const { data, loading, error, load } = useResource<Conversation>();
async function read() {
  if (data.value?.status === "accepted")
    await chatsApi.read(id).catch(() => undefined);
}
async function scroll() {
  await nextTick();
  bottom.value?.scrollIntoView({ block: "nearest" });
}
async function refresh() {
  await load(() => chatsApi.get(id), true);
  if (data.value && ["accepted", "closed"].includes(data.value.status)) {
    try {
      let result = await chatsApi.messages(id);
      totalPages.value = result.totalPages;
      page.value = Math.max(1, result.totalPages);
      if (page.value > 1) result = await chatsApi.messages(id, page.value);
      messages.value = result.items;
      await read();
      await scroll();
    } catch (e) {
      actionError.value = errorMessage(e);
    }
  }
}
onMounted(refresh);
watch(
  () => realtime.status,
  (status) => {
    if (status === "connected") void refresh();
  },
);
watch(
  () => realtime.conversationRevision,
  () => {
    void refresh();
  },
);
watch(
  () => realtime.lastMessage,
  (m) => {
    if (m?.conversationId !== id) return;
    if (!messages.value.some((v) => v.id === m.id)) messages.value.push(m);
    void read();
    void scroll();
  },
);
watch(
  () => realtime.lastRead,
  (value) => {
    if (value?.conversationId === id)
      for (const m of messages.value)
        if (m.isMine && !m.readAt) m.readAt = value.readAt;
  },
);
async function action(value: ConversationAction) {
  if (
    busy.value ||
    !(await ui.confirm(
      "대화 상태를 변경할까요?",
      "서로의 의사를 존중하며 대화해 주세요.",
      "확인",
    ))
  )
    return;
  busy.value = true;
  try {
    await chatsApi.action(id, value);
    await refresh();
  } catch (e) {
    actionError.value = errorMessage(e);
  } finally {
    busy.value = false;
  }
}
async function older() {
  try {
    const result = await chatsApi.messages(id, page.value - 1);
    messages.value.unshift(
      ...result.items.filter((m) => !messages.value.some((v) => v.id === m.id)),
    );
    page.value--;
  } catch (e) {
    actionError.value = errorMessage(e);
  }
}
async function send() {
  if (busy.value) return;
  pending.value ??= { content: content.value, requestId: crypto.randomUUID() };
  busy.value = true;
  actionError.value = "";
  try {
    const m = await chatsApi.send(
      id,
      pending.value.content,
      pending.value.requestId,
    );
    if (!messages.value.some((v) => v.id === m.id)) messages.value.push(m);
    pending.value = undefined;
    content.value = "";
    await scroll();
  } catch (e) {
    actionError.value = errorMessage(e);
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <PageHeader title="둘만의 이야기"
    >
<RouterLink class="btn btn-secondary" to="/chats"
      >대화 목록</RouterLink
    >
</PageHeader
  ><StatePanel :loading="loading && !data" :error="error" @retry="refresh"
    >
<section v-if="data" class="card">
      <div class="flex items-center justify-between flex-wrap gap-3">
        <span class="tag">{{ conversationLabel[data.status] }}</span>
        <div class="flex gap-4">
          <RouterLink class="text-link" :to="`/emotions/${data.emotionId}`"
            >처음 편지 보기</RouterLink
          ><button
            class="text-link"
            @click="ui.report = { type: 'conversation', id }"
          >
            신고
</button
          ><button
            v-if="data.status === 'accepted'"
            class="text-link"
            :disabled="busy"
            @click="action('close')"
          >
            대화 마치기
          </button>
        </div>
      </div>
      <div v-if="data.status === 'pending'" class="state-panel">
        <h2 class="card-title">
          {{
            data.isRequester
              ? "상대방의 답을 기다리고 있어요."
              : "함께 이야기해 볼까요?"
          }}
        </h2>
        <p>수락한 뒤에만 메시지를 주고받을 수 있어요.</p>
        <button
          v-if="data.isRequester"
          class="btn btn-secondary"
          :disabled="busy"
          @click="action('cancel')"
        >
          신청 취소
        </button>
        <div v-else class="flex gap-3">
          <button
            class="btn btn-primary"
            :disabled="busy"
            @click="action('accept')"
          >
            수락
</button
          ><button
            class="btn btn-secondary"
            :disabled="busy"
            @click="action('reject')"
          >
            거절
          </button>
        </div>
      </div>
      <template v-else-if="['accepted', 'closed'].includes(data.status)"
        >
<p
          v-if="realtime.status !== 'connected'"
          class="error-text mt-4"
          role="status"
        >
          실시간 연결을 다시 시도하고 있어요. 재연결 시 메시지를 새로
          불러옵니다.
        </p>
        <div
          class="chat-log"
          role="log"
          aria-label="대화 메시지"
          aria-live="polite"
        >
          <button
            v-if="page > 1"
            class="btn btn-secondary mx-auto"
            @click="older"
          >
            이전 메시지
          </button>
          <p v-if="!messages.length" class="muted text-center my-8">
            첫 인사를 건네보세요.
          </p>
          <article
            v-for="m in messages"
            :key="m.id"
            :class="['chat-message', { mine: m.isMine }]"
          >
            <p class="body-text">{{ m.content }}</p>
            <small
              >{{ dateTime(m.createdAt) }}
              {{ m.isMine && m.readAt ? "· 읽음" : "" }}</small
            >
          </article>
          <div ref="bottom"></div>
        </div>
        <p v-if="data.status === 'closed'" class="muted mb-4">
          마친 대화입니다. 주고받은 메시지는 계속 확인할 수 있어요.
        </p>
        <form
          v-if="data.status === 'accepted'"
          class="grid gap-3"
          @submit.prevent="send"
        >
          <label class="field"
            >메시지<textarea
              v-model.trim="content"
              :disabled="!!pending"
              required
              maxlength="10000"
              rows="2"
              placeholder="따뜻한 한마디를 건네보세요."
              @keydown.enter="submitOnEnter"></textarea></label
          ><button
            type="submit"
            class="btn btn-primary justify-self-end"
            :disabled="busy || !content"
          >
            {{
              busy
                ? "전송 중…"
                : pending
                  ? "같은 메시지 다시 전송"
                  : "메시지 보내기"
            }}
          </button>
        </form>
</template
      >
      <p v-else class="muted my-8">
        {{ conversationLabel[data.status] }}입니다. 더 이상 메시지를 보낼 수
        없어요.<span v-if="data.retryAfter">
          재신청 가능 시각: {{ dateTime(data.retryAfter) }}</span
        >
      </p>
      <p v-if="actionError" class="error-text mt-4" role="alert">
        {{ actionError }}
      </p>
    </section>
</StatePanel
  >
</template>
