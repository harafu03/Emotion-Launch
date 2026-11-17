<script setup lang="ts">
import { ref } from "vue";
import { useUiStore } from "@/stores/ui";
import { safetyApi } from "@/api";
import { errorMessage } from "@/api/client";
import BaseDialog from "./BaseDialog.vue";
const ui = useUiStore();
const reason = ref("harassment");
const description = ref("");
const busy = ref(false);
const error = ref("");
async function send() {
  if (!ui.report) return;
  busy.value = true;
  error.value = "";
  try {
    await safetyApi.report(
      ui.report.type,
      ui.report.id,
      reason.value,
      description.value,
    );
    ui.report = null;
    ui.toast("신고가 접수되었어요. 꼼꼼히 확인할게요.");
  } catch (e) {
    error.value = errorMessage(e);
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <BaseDialog
    title="이 이야기를 신고할까요?"
    :close-disabled="busy"
    @close="ui.report = null"
    >
<p class="muted mt-3">
      더 안전한 마음 쉼터를 위해 신고 내용을 확인할게요. 상대방에게 신고자의
      정보는 전하지 않아요.
    </p>
    <form class="mt-6 grid gap-4" @submit.prevent="send">
      <label class="field"
        >신고 사유<select v-model="reason">
          <option value="harassment">괴롭힘 · 모욕적인 내용</option>
          <option value="spam">광고 · 반복 게시물</option>
          <option value="inappropriate">부적절한 내용</option>
          <option value="privacy">개인정보 노출</option>
          <option value="other">그 밖의 사유</option>
        </select></label
      ><label class="field"
        >추가 설명 <span class="optional">선택</span
        ><textarea
          v-model="description"
          rows="3"
          maxlength="2000"
          placeholder="확인이 필요한 내용을 알려주세요."
        ></textarea>
      </label>
      <p v-if="error" class="error-text" role="alert">{{ error }}</p>
      <button class="btn btn-primary w-full" :disabled="busy">
        {{ busy ? "접수 중…" : "신고 접수하기" }}
      </button>
    </form>
</BaseDialog
  >
</template>
