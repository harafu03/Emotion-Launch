<template>
  <main class="board-page">
    <header class="page-header">
      <p class="eyebrow">COMMUNITY</p>
      <h1>게시판</h1>
      <p class="description">최근 게시글을 확인해 보세요.</p>
    </header>

    <section class="board-panel" aria-label="게시글 목록">
      <div class="panel-header">
        <h2>전체 게시글</h2>
        <span class="post-count">{{ boards.length }}개</span>
      </div>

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
          <p class="post-author">작성자 · {{ board.author }}</p>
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
      loading: true,
      error: "",
    };
  },
  mounted() {
    this.fetchBoards();
  },
  methods: {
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
  padding: 20px 24px;
  border-bottom: 1px solid #edf0f5;
}

.panel-header h2 {
  margin-bottom: 0;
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
  margin-bottom: 0;
}

@media (max-width: 520px) {
  .board-page {
    padding: 40px 16px;
  }

  .post-heading {
    align-items: flex-start;
    flex-direction: column;
    gap: 0;
  }
}
</style>
