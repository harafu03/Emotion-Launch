<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useRoute } from "vue-router";
import { emotionsApi } from "@/api";
import type { EmotionDetail, Reactions } from "@/api/types";
import { errorMessage } from "@/api/client";
import { useUiStore } from "@/stores/ui";
import { dateTime } from "@/lib/format";
import DiscussionThread from "@/components/DiscussionThread.vue";
import PageHeader from "@/components/PageHeader.vue";
import StatePanel from "@/components/StatePanel.vue";
import { useResource } from "@/composables/useResource";

const id = Number(useRoute().params.id);
const ui = useUiStore();
const reactions = ref<Reactions>();
const actionError = ref("");
const reacting = ref(false);
const { data, loading, error, load } = useResource<EmotionDetail>();
async function refresh() {
  await load(async () => {
    const detail = await emotionsApi.get(id);
    if (!detail.deliveries) await emotionsApi.read(id);
    return detail;
  });
  if (data.value)
    try {
      reactions.value = await emotionsApi.reactions(id);
    } catch (e) {
      actionError.value = errorMessage(e);
    }
}
onMounted(refresh);
async function react(type: string) {
  if (reacting.value) return;
  reacting.value = true;
  try {
    reactions.value =
      reactions.value?.myReaction === type
        ? await emotionsApi.unreact(id)
        : await emotionsApi.react(id, type);
  } catch (e) {
    actionError.value = errorMessage(e);
  } finally {
    reacting.value = false;
  }
}
</script>
<template>
  <PageHeader eyebrow="A LETTER FOR THE HEART" title="마음 한 통"
    >
<RouterLink class="btn btn-secondary" to="/emotion-list"
      >보관함</RouterLink
    >
</PageHeader
  ><StatePanel :loading="loading" :error="error" @retry="refresh"
    >
<template v-if="data"
      >
<article class="card letter-detail">
        <span class="tag">{{
          data.deliveries ? "내가 보낸 마음" : "나에게 도착한 마음"
        }}</span>
        <h2 class="text-2xl font-bold mt-5">{{ data.emotion.title }}</h2>
        <p class="muted mt-3">
          {{ data.emotion.anonymousName }} ·
          {{ dateTime(data.emotion.createdAt) }}
        </p>
        <p class="body-text mt-8">{{ data.emotion.content }}</p>
        <div v-if="data.deliveries" class="success-text mt-6">
          전달
          {{
            data.deliveries.filter((d) => ["sent", "read"].includes(d.status))
              .length
          }}명 · 읽음
          {{ data.deliveries.filter((d) => d.status === "read").length }}명
        </div>
        <div class="flex flex-wrap gap-3 mt-7">
          <button
            v-for="item in [
              { id: 'empathy', name: '공감해요 ♡' },
              { id: 'comfort', name: '위로해요' },
              { id: 'support', name: '응원해요' },
            ]"
            :key="item.id"
            :class="[
              'btn',
              reactions?.myReaction === item.id
                ? 'btn-primary'
                : 'btn-secondary',
            ]"
            :aria-pressed="reactions?.myReaction === item.id"
            :disabled="reacting"
            @click="react(item.id)"
          >
            {{ item.name }}
            {{
              reactions?.counts.find((c) => c.reactionType === item.id)
                ?.count ?? 0
            }}
</button
          ><button
            v-if="!data.deliveries"
            class="text-link"
            @click="ui.report = { type: 'emotion', id }"
          >
            신고
          </button>
        </div>
        <p v-if="actionError" class="error-text mt-4" role="alert">
          {{ actionError }}
        </p>
      </article>
      <p class="field-hint mt-4">
        이 토론은 편지 작성자와 실제 수신자만 볼 수 있어요. 작성자는 댓글을 통해
        1:1 대화를 신청할 수 있어요.
      </p>
      <DiscussionThread
        :id="id"
        kind="emotion"
        :can-invite="!!data.deliveries" />
</template
  >
</StatePanel>
</template>
