<template>
  <main class="discussion-page">
    <header class="page-header">
      <router-link to="/emotion-list" class="back-link">
        받은 감정 보관함
      </router-link>
      <h1>감정 토론</h1>
      <p class="subtitle">이 감정을 보낸 사람과 받은 사람만 참여할 수 있습니다.</p>
    </header>

    <div v-if="loading" class="message" role="status">
      토론을 불러오는 중입니다...
    </div>
    <div v-else-if="error" class="message error" role="alert">
      {{ error }}
    </div>
    <template v-else-if="thread">
      <article class="emotion-panel">
        <p class="sender-name">보낸 이 · {{ thread.history.anonymousName }}</p>
        <h2>{{ thread.history.title }}</h2>
        <p class="emotion-content">{{ thread.history.content }}</p>
        <aside v-if="thread.history.note" class="private-note">
          <strong>내 메모</strong>
          <p>{{ thread.history.note }}</p>
        </aside>
      </article>

      <section class="comments-panel" aria-label="감정 토론 댓글">
        <div class="comments-heading">
          <h2>댓글</h2>
          <span>{{ thread.comments.length }}개</span>
        </div>

        <form class="comment-form" @submit.prevent="submitComment">
          <label for="new-comment">댓글 남기기</label>
          <textarea
            id="new-comment"
            v-model="draft"
            rows="3"
            maxlength="2000"
            required
            placeholder="감정에 대한 생각을 나눠 보세요."
          />
          <p v-if="actionError" class="error" role="alert">{{ actionError }}</p>
          <button type="submit" class="primary-button" :disabled="saving">
            {{ saving ? "등록 중..." : "댓글 등록" }}
          </button>
        </form>

        <p v-if="thread.comments.length === 0" class="empty-comments">
          아직 댓글이 없습니다. 첫 댓글을 남겨 보세요.
        </p>
        <ul v-else class="comment-list">
          <li
            v-for="comment in thread.comments"
            :key="comment.id"
            class="comment"
          >
            <div class="comment-header">
              <span class="comment-author">
                {{ comment.authorId === userId ? "나" : comment.authorId }}
              </span>
              <time :datetime="comment.createdAt">
                {{ formatDate(comment.createdAt) }}
              </time>
            </div>
            <form
              v-if="editingCommentId === comment.id"
              class="edit-comment-form"
              @submit.prevent="saveComment(comment)"
            >
              <textarea v-model="editingContent" rows="3" maxlength="2000" required />
              <div class="comment-actions">
                <button type="submit" class="text-button" :disabled="saving">
                  저장
                </button>
                <button
                  type="button"
                  class="text-button"
                  :disabled="saving"
                  @click="cancelEdit"
                >
                  취소
                </button>
              </div>
            </form>
            <template v-else>
              <p class="comment-content">{{ comment.content }}</p>
              <div v-if="comment.authorId === userId" class="comment-actions">
                <button
                  type="button"
                  class="text-button"
                  @click="startEdit(comment)"
                >
                  수정
                </button>
                <button
                  type="button"
                  class="text-button delete-button"
                  :disabled="deletingCommentId === comment.id"
                  @click="deleteComment(comment)"
                >
                  {{ deletingCommentId === comment.id ? "삭제 중..." : "삭제" }}
                </button>
              </div>
            </template>
          </li>
        </ul>
      </section>
    </template>
  </main>
</template>

<script>
export default {
  name: "EmotionDiscussionView",
  data() {
    return {
      thread: null,
      userId: "",
      draft: "",
      editingCommentId: null,
      editingContent: "",
      loading: true,
      saving: false,
      deletingCommentId: null,
      error: "",
      actionError: "",
    };
  },
  mounted() {
    this.fetchProfile();
    this.fetchThread();
  },
  watch: {
    "$route.params.id"() {
      this.fetchThread();
    },
  },
  methods: {
    async fetchProfile() {
      const token = window.localStorage.getItem("accessToken");
      if (!token) {
        await this.$router.replace("/login");
        return;
      }

      try {
        const response = await fetch("/api/users/me", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (await this.handleUnauthorized(response)) return;
        if (!response.ok) {
          throw new Error(
            await readResponseError(response, "사용자 정보를 불러오지 못했습니다."),
          );
        }
        const user = await response.json();
        this.userId = user.userId;
      } catch (error) {
        this.actionError =
          error instanceof TypeError
            ? "서버에 연결할 수 없습니다. 네트워크와 서버 상태를 확인해 주세요."
            : error.message;
      }
    },
    async fetchThread() {
      const token = window.localStorage.getItem("accessToken");
      if (!token) {
        await this.$router.replace("/login");
        return;
      }

      this.loading = true;
      this.error = "";
      try {
        const response = await fetch(
          `/api/emotion-history/${this.$route.params.id}`,
          { headers: { Authorization: `Bearer ${token}` } },
        );
        if (await this.handleUnauthorized(response)) return;
        if (!response.ok) {
          throw new Error(
            await readResponseError(response, "토론을 불러오지 못했습니다."),
          );
        }

        const thread = await response.json();
        if (!thread?.history || !Array.isArray(thread.comments)) {
          throw new Error("토론 응답 형식이 올바르지 않습니다.");
        }
        this.thread = thread;
      } catch (error) {
        this.error =
          error instanceof TypeError
            ? "서버에 연결할 수 없습니다. 네트워크와 서버 상태를 확인해 주세요."
            : error.message;
      } finally {
        this.loading = false;
      }
    },
    async submitComment() {
      const content = this.draft.trim();
      if (!content) {
        this.actionError = "댓글 내용을 입력해 주세요.";
        return;
      }
      const token = window.localStorage.getItem("accessToken");
      if (!token) {
        await this.$router.replace("/login");
        return;
      }

      this.saving = true;
      this.actionError = "";
      try {
        const response = await fetch(
          `/api/emotion-history/${this.thread.history.id}/comments`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ content }),
          },
        );
        if (await this.handleUnauthorized(response)) return;
        if (!response.ok) {
          throw new Error(
            await readResponseError(response, "댓글 등록에 실패했습니다."),
          );
        }
        this.draft = "";
        await this.fetchThread();
      } catch (error) {
        this.actionError =
          error instanceof TypeError
            ? "서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요."
            : error.message;
      } finally {
        this.saving = false;
      }
    },
    startEdit(comment) {
      if (comment.authorId !== this.userId) {
        this.actionError = "작성한 댓글만 수정할 수 있습니다.";
        return;
      }
      this.editingCommentId = comment.id;
      this.editingContent = comment.content;
      this.actionError = "";
    },
    cancelEdit() {
      this.editingCommentId = null;
      this.editingContent = "";
    },
    async saveComment(comment) {
      if (comment.authorId !== this.userId) {
        this.actionError = "작성한 댓글만 수정할 수 있습니다.";
        return;
      }
      const content = this.editingContent.trim();
      if (!content) {
        this.actionError = "댓글 내용을 입력해 주세요.";
        return;
      }
      const token = window.localStorage.getItem("accessToken");
      if (!token) {
        await this.$router.replace("/login");
        return;
      }

      this.saving = true;
      this.actionError = "";
      try {
        const response = await fetch(
          `/api/emotion-history/${this.thread.history.id}/comments/${comment.id}`,
          {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ content }),
          },
        );
        if (await this.handleUnauthorized(response)) return;
        if (!response.ok) {
          throw new Error(
            await readResponseError(response, "댓글 수정에 실패했습니다."),
          );
        }
        this.cancelEdit();
        await this.fetchThread();
      } catch (error) {
        this.actionError =
          error instanceof TypeError
            ? "서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요."
            : error.message;
      } finally {
        this.saving = false;
      }
    },
    async deleteComment(comment) {
      if (comment.authorId !== this.userId) {
        this.actionError = "작성한 댓글만 삭제할 수 있습니다.";
        return;
      }
      if (!window.confirm("이 댓글을 삭제할까요?")) return;

      const token = window.localStorage.getItem("accessToken");
      if (!token) {
        await this.$router.replace("/login");
        return;
      }

      this.deletingCommentId = comment.id;
      this.actionError = "";
      try {
        const response = await fetch(
          `/api/emotion-history/${this.thread.history.id}/comments/${comment.id}`,
          {
            method: "DELETE",
            headers: { Authorization: `Bearer ${token}` },
          },
        );
        if (await this.handleUnauthorized(response)) return;
        if (!response.ok) {
          throw new Error(
            await readResponseError(response, "댓글 삭제에 실패했습니다."),
          );
        }
        this.thread.comments = this.thread.comments.filter(
          (item) => item.id !== comment.id,
        );
      } catch (error) {
        this.actionError =
          error instanceof TypeError
            ? "서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요."
            : error.message;
      } finally {
        this.deletingCommentId = null;
      }
    },
    async handleUnauthorized(response) {
      if (response.status !== 401) return false;
      window.localStorage.removeItem("accessToken");
      await this.$router.replace("/login");
      return true;
    },
    formatDate(value) {
      return new Date(value).toLocaleString("ko-KR");
    },
  },
};

async function readResponseError(response, fallback) {
  const result = await response.json();
  const message = result?.message;

  if (Array.isArray(message)) return message.join(" ");
  if (typeof message === "string") return message;
  return fallback;
}
</script>

<style scoped>
.discussion-page {
  box-sizing: border-box;
  width: min(100% - 32px, 760px);
  margin: 40px auto;
  color: #172033;
  text-align: left;
}
.page-header {
  margin-bottom: 24px;
}
.back-link {
  color: #5268d8;
  font-size: 13px;
  text-decoration: none;
}
h1 {
  margin: 10px 0 6px;
}
.subtitle,
.sender-name,
.comment-header time {
  color: #667085;
  font-size: 13px;
}
.emotion-panel,
.comments-panel {
  margin-bottom: 20px;
  padding: 22px;
  border: 1px solid #e4e8f0;
  border-radius: 12px;
  background: #fff;
  box-shadow: 0 6px 20px rgb(23 32 51 / 4%);
}
.sender-name {
  margin: 0 0 8px;
}
.emotion-panel h2 {
  margin: 0 0 14px;
  font-size: 20px;
}
.emotion-content,
.comment-content {
  color: #424b5d;
  line-height: 1.65;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.private-note {
  margin-top: 20px;
  padding: 12px;
  border-radius: 8px;
  background: #f5f7fb;
  color: #667085;
  font-size: 13px;
}
.private-note p {
  margin: 6px 0 0;
  white-space: pre-wrap;
}
.comments-heading,
.comment-header,
.comment-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.comments-heading h2 {
  margin: 0;
  font-size: 18px;
}
.comments-heading span {
  color: #667085;
  font-size: 13px;
}
.comment-form {
  display: grid;
  gap: 8px;
  margin: 20px 0 24px;
}
.comment-form label {
  font-size: 13px;
  font-weight: 650;
}
textarea {
  box-sizing: border-box;
  width: 100%;
  padding: 10px 12px;
  border: 1px solid #d9deea;
  border-radius: 7px;
  font: inherit;
  resize: vertical;
}
.primary-button,
.text-button {
  justify-self: end;
  padding: 8px 12px;
  border: 0;
  border-radius: 6px;
  cursor: pointer;
  font: inherit;
  font-size: 13px;
}
.primary-button {
  background: #5268d8;
  color: white;
}
.primary-button:disabled,
.text-button:disabled {
  cursor: wait;
  opacity: 0.6;
}
.empty-comments,
.message {
  padding: 20px 0;
  color: #667085;
  text-align: center;
}
.comment-list {
  margin: 0;
  padding: 0;
  list-style: none;
}
.comment {
  padding: 18px 0;
  border-top: 1px solid #edf0f5;
}
.comment-header {
  justify-content: flex-start;
  font-size: 13px;
}
.comment-author {
  font-weight: 650;
}
.comment-header time {
  margin-left: auto;
}
.comment-content {
  margin: 12px 0;
}
.comment-actions {
  justify-content: flex-end;
  gap: 4px;
}
.text-button {
  background: #eef2ff;
  color: #4f46e5;
}
.delete-button,
.error {
  color: #b42318;
}
.edit-comment-form {
  display: grid;
  gap: 8px;
  margin-top: 12px;
}
</style>
