<template>
  <main class="board-page">
    <header class="page-header">
      <div class="header-row">
        <div>
          <p class="eyebrow">COMMUNITY</p>
          <h1>게시판</h1>
          <p class="description">최근 게시글을 확인해 보세요.</p>
        </div>
        <div class="account">
          <span v-if="userId">{{ userId }}님</span>
          <button type="button" class="logout-button" @click="logout">
            로그아웃
          </button>
        </div>
      </div>
      <p v-if="profileError" class="profile-error" role="alert">
        {{ profileError }}
      </p>
    </header>

    <section class="board-panel" aria-label="게시글 목록">
      <div class="panel-header">
        <div class="panel-title">
          <h2>전체 게시글</h2>
          <span class="post-count">{{ boards.length }}개</span>
        </div>
        <button
          type="button"
          class="primary-button"
          :disabled="!userId"
          @click="startCreate"
        >
          글쓰기
        </button>
      </div>

      <form
        v-if="editorOpen"
        class="board-editor"
        @submit.prevent="saveBoard"
      >
        <div class="editor-heading">
          <h3>{{ editingId === null ? "새 게시글" : "게시글 수정" }}</h3>
          <button
            type="button"
            class="text-button"
            :disabled="saving"
            @click="closeEditor"
          >
            취소
          </button>
        </div>
        <label for="board-title">제목</label>
        <input
          id="board-title"
          v-model.trim="draft.title"
          type="text"
          maxlength="200"
          required
        />
        <label for="board-content">내용</label>
        <textarea
          id="board-content"
          v-model="draft.content"
          rows="5"
          required
        />
        <p v-if="editorError" class="form-error" role="alert">
          {{ editorError }}
        </p>
        <button type="submit" class="primary-button" :disabled="saving">
          {{
            saving
              ? "저장 중..."
              : editingId === null
                ? "게시글 등록"
                : "수정 저장"
          }}
        </button>
      </form>

      <p v-if="actionError" class="action-error" role="alert">
        {{ actionError }}
      </p>
      <p v-if="loading" class="message" role="status">
        게시글을 불러오는 중입니다...
      </p>
      <div v-else-if="error" class="message error-message" role="alert">
        <p>{{ error }}</p>
        <button type="button" class="retry-button" @click="fetchBoards">
          다시 시도
        </button>
      </div>
      <p v-else-if="boards.length === 0" class="message">
        아직 등록된 게시글이 없습니다.
      </p>

      <ul v-else class="post-list">
        <li v-for="board in boards" :key="board.id" class="post">
          <div class="post-heading">
            <h3>{{ board.title }}</h3>
            <time :datetime="board.createdAt">{{
              formatDate(board.createdAt)
            }}</time>
          </div>
          <p class="post-content">{{ board.content }}</p>
          <div class="post-footer">
            <p class="post-author">작성자 · {{ board.author }}</p>
            <div
              v-if="board.author === userId"
              class="post-actions"
              style="margin-right: 0.25rem"
            >
              <button
                type="button"
                class="text-button"
                @click="startEdit(board)"
              >
                수정
              </button>
              <button
                type="button"
                class="text-button delete-button"
                :disabled="deletingId === board.id"
                @click="deleteBoard(board)"
              >
                {{ deletingId === board.id ? "삭제 중..." : "삭제" }}
              </button>
            </div>
          </div>
        </li>
      </ul>
    </section>
  </main>
</template>

<script>
export default {
  name: "HomeView",
  data() {
    return {
      boards: [],
      userId: "",
      profileError: "",
      editorOpen: false,
      editingId: null,
      editingAuthor: "",
      draft: { title: "", content: "" },
      saving: false,
      deletingId: null,
      editorError: "",
      actionError: "",
      loading: true,
      error: "",
    };
  },
  mounted() {
    this.fetchBoards();
    this.fetchProfile();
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

        if (response.status === 401) {
          window.localStorage.removeItem("accessToken");
          await this.$router.replace("/login");
          return;
        }

        if (!response.ok) {
          throw new Error(
            `사용자 정보를 불러오지 못했습니다. (HTTP ${response.status})`,
          );
        }

        const user = await response.json();
        this.userId = user.userId;
      } catch (error) {
        this.profileError =
          error instanceof TypeError
            ? "서버에 연결할 수 없습니다. 네트워크와 서버 상태를 확인해 주세요."
            : error.message;
      }
    },
    async logout() {
      window.localStorage.removeItem("accessToken");
      await this.$router.replace("/login");
    },
    startCreate() {
      this.editingId = null;
      this.draft = { title: "", content: "" };
      this.editorError = "";
      this.actionError = "";
      this.editorOpen = true;
    },
    startEdit(board) {
      if (board.author !== this.userId) {
        this.actionError = "작성자만 게시글을 수정할 수 있습니다.";
        return;
      }

      this.editingId = board.id;
      this.editingAuthor = board.author;
      this.draft = { title: board.title, content: board.content };
      this.editorError = "";
      this.actionError = "";
      this.editorOpen = true;
    },
    closeEditor() {
      this.editorOpen = false;
      this.editingId = null;
      this.editingAuthor = "";
      this.draft = { title: "", content: "" };
      this.editorError = "";
    },
    async saveBoard() {
      const isEditing = this.editingId !== null;
      if (isEditing && this.editingAuthor !== this.userId) {
        this.editorError = "작성자만 게시글을 수정할 수 있습니다.";
        return;
      }
      if (!isEditing && !this.userId) {
        this.editorError = "작성자 정보를 확인한 뒤 다시 시도해 주세요.";
        return;
      }

      const token = window.localStorage.getItem("accessToken");
      if (!token) {
        await this.$router.replace("/login");
        return;
      }

      this.saving = true;
      this.editorError = "";
      this.actionError = "";

      try {
        const response = await fetch(
          isEditing ? `/api/boards/${this.editingId}` : "/api/boards",
          {
            method: isEditing ? "PATCH" : "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              title: this.draft.title,
              content: this.draft.content,
            }),
          },
        );

        if (response.status === 401) {
          window.localStorage.removeItem("accessToken");
          await this.$router.replace("/login");
          return;
        }

        if (!response.ok) {
          throw new Error(
            await readResponseError(
              response,
              isEditing
                ? "게시글 수정에 실패했습니다."
                : "게시글 등록에 실패했습니다.",
            ),
          );
        }

        this.closeEditor();
        await this.fetchBoards();
      } catch (error) {
        this.editorError =
          error instanceof TypeError
            ? "서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요."
            : error.message;
      } finally {
        this.saving = false;
      }
    },
    async deleteBoard(board) {
      if (board.author !== this.userId) {
        this.actionError = "작성자만 게시글을 삭제할 수 있습니다.";
        return;
      }

      if (!window.confirm(`"${board.title}" 게시글을 삭제할까요?`)) {
        return;
      }

      const token = window.localStorage.getItem("accessToken");
      if (!token) {
        await this.$router.replace("/login");
        return;
      }

      this.deletingId = board.id;
      this.actionError = "";

      try {
        const response = await fetch(`/api/boards/${board.id}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        });

        if (response.status === 401) {
          window.localStorage.removeItem("accessToken");
          await this.$router.replace("/login");
          return;
        }

        if (!response.ok) {
          throw new Error(
            await readResponseError(response, "게시글 삭제에 실패했습니다."),
          );
        }

        this.boards = this.boards.filter((item) => item.id !== board.id);
        if (this.editingId === board.id) {
          this.closeEditor();
        }
      } catch (error) {
        this.actionError =
          error instanceof TypeError
            ? "서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요."
            : error.message;
      } finally {
        this.deletingId = null;
      }
    },
    async fetchBoards() {
      this.loading = true;
      this.error = "";

      try {
        const response = await fetch("/api/boards", {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
          },
        });
        if (!response.ok) {
          throw new Error(
            `게시글을 불러오지 못했습니다. (HTTP ${response.status})`,
          );
        }

        const boards = await response.json();
        if (!Array.isArray(boards)) {
          throw new Error("게시글 응답 형식이 올바르지 않습니다.");
        }

        this.boards = boards;
      } catch (error) {
        this.error =
          error instanceof TypeError
            ? "서버에 연결할 수 없습니다. 네트워크와 서버 상태를 확인해 주세요."
            : error.message;
      } finally {
        this.loading = false;
      }
    },
    formatDate(value) {
      return new Date(value).toLocaleString("ko-KR");
    },
  },
};

async function readResponseError(response, fallback) {
  const result = await response.json();
  const message = result?.message;

  if (Array.isArray(message)) {
    return message.join(" ");
  }
  if (typeof message === "string") {
    return message;
  }
  return fallback;
}
</script>

<style scoped>
.board-page {
  box-sizing: border-box;
  min-height: 100vh;
  padding: 64px 24px;
  background: #f5f7fb;
  color: #172033;
  text-align: left;
}

.page-header,
.board-panel {
  width: min(100%, 760px);
  margin: 0 auto;
}

.page-header {
  margin-bottom: 32px;
}

.header-row {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 20px;
}

.account {
  display: flex;
  align-items: center;
  gap: 12px;
  padding-bottom: 3px;
  color: #667085;
  font-size: 14px;
}

.logout-button {
  padding: 8px 12px;
  border: 1px solid #d9deea;
  border-radius: 7px;
  background: #fff;
  color: #424b5d;
  cursor: pointer;
  font: inherit;
}

.profile-error {
  margin: 12px 0 0;
  color: #b42318;
  font-size: 13px;
}

.eyebrow {
  margin: 0 0 10px;
  color: #5268d8;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.12em;
}

h1,
h2,
h3,
p {
  margin-top: 0;
}

h1 {
  margin-bottom: 8px;
  font-size: 34px;
}

.description {
  margin-bottom: 0;
  color: #667085;
}

.board-panel {
  overflow: hidden;
  border: 1px solid #e4e8f0;
  border-radius: 14px;
  background: #fff;
  box-shadow: 0 8px 24px rgb(23 32 51 / 5%);
}

.panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 20px 24px;
  border-bottom: 1px solid #edf0f5;
}

.panel-title {
  display: flex;
  align-items: center;
  gap: 12px;
}

.panel-title h2 {
  margin: 0;
  font-size: 17px;
}

.post-count {
  color: #667085;
  font-size: 14px;
}

.message {
  padding: 36px 24px;
  color: #667085;
  text-align: center;
}

.primary-button {
  min-height: 38px;
  padding: 0 14px;
  border: 0;
  border-radius: 7px;
  background: #5268d8;
  color: #fff;
  cursor: pointer;
  font: inherit;
  font-size: 14px;
  font-weight: 650;
}

.primary-button:hover:not(:disabled) {
  background: #4056c5;
}

.primary-button:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.board-editor {
  display: grid;
  gap: 10px;
  padding: 24px;
  border-bottom: 1px solid #edf0f5;
  background: #fbfcff;
}

.editor-heading,
.post-footer,
.post-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.editor-heading h3 {
  margin: 0;
  font-size: 16px;
}

.board-editor label {
  margin-top: 6px;
  font-size: 13px;
  font-weight: 650;
}

.board-editor input,
.board-editor textarea {
  box-sizing: border-box;
  width: 100%;
  padding: 11px 12px;
  border: 1px solid #d9deea;
  border-radius: 7px;
  color: #172033;
  font: inherit;
}

.board-editor textarea {
  resize: vertical;
  line-height: 1.6;
}

.board-editor input:focus,
.board-editor textarea:focus {
  border-color: #5268d8;
  outline: 3px solid rgb(82 104 216 / 14%);
}

.board-editor > .primary-button {
  justify-self: end;
}

.text-button {
  padding: 6px 9px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: #5268d8;
  cursor: pointer;
  font: inherit;
  font-size: 13px;
}

.text-button:hover:not(:disabled) {
  background: #f0f2ff;
}

.text-button:disabled {
  cursor: wait;
  opacity: 0.6;
}

.delete-button {
  color: #b42318;
}

.delete-button:hover:not(:disabled) {
  background: #fef3f2;
}

.post-footer {
  align-items: baseline;
}

.post-actions {
  justify-content: flex-end;
  gap: 4px;
}

.form-error,
.action-error {
  margin: 0;
  color: #b42318;
  font-size: 13px;
}

.action-error {
  padding: 14px 24px 0;
}

.error-message {
  color: #b42318;
}

.retry-button {
  padding: 8px 14px;
  border: 0;
  border-radius: 7px;
  background: #5268d8;
  color: #fff;
  cursor: pointer;
  font: inherit;
}

.post-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.post {
  padding: 24px;
}

.post + .post {
  border-top: 1px solid #edf0f5;
}

.post-heading {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 16px;
}

.post-heading h3 {
  margin-bottom: 10px;
  font-size: 18px;
}

.post-heading time,
.post-author {
  color: #7a8497;
  font-size: 13px;
}

.post-heading time {
  flex-shrink: 0;
}

.post-content {
  margin-bottom: 18px;
  color: #424b5d;
  line-height: 1.6;
  white-space: pre-wrap;
}

.post-author {
  margin: 0;
}

@media (max-width: 520px) {
  .board-page {
    padding: 40px 16px;
  }

  .header-row {
    align-items: flex-start;
  }

  .account {
    align-items: flex-end;
    flex-direction: column;
    gap: 8px;
  }

  .panel-header {
    align-items: flex-start;
    padding: 18px;
  }

  .panel-title {
    align-items: flex-start;
    flex-direction: column;
    gap: 4px;
  }

  .board-editor {
    padding: 18px;
  }

  .post-heading {
    align-items: flex-start;
    flex-direction: column;
    gap: 0;
  }

  .post-footer {
    align-items: flex-start;
    flex-direction: column;
    gap: 8px;
  }
}
</style>
