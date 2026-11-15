<template>
  <main class="list-container">
    <h1>
      {{ activeTab === "received" ? "📥 받은 감정 보관함" : "📤 보낸 감정" }}
    </h1>
    <p class="subtitle">
      {{
        activeTab === "received"
          ? "다른 사용자에게 받은 감정은 자동 저장됩니다. 원문은 보존되며 나만의 메모를 남길 수 있습니다."
          : "내가 다른 사용자에게 보낸 감정은 삭제하거나 주워담을 수 없습니다."
      }}
    </p>

    <div class="history-tabs" role="tablist" aria-label="감정 보관함">
      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'received'"
        :class="{ active: activeTab === 'received' }"
        @click="selectTab('received')"
      >
        받은 감정
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="activeTab === 'sent'"
        :class="{ active: activeTab === 'sent' }"
        @click="selectTab('sent')"
      >
        보낸 감정
      </button>
    </div>

    <p v-if="actionError" class="error-msg" role="alert">
      {{ actionError }}
    </p>
    <div v-if="loading" class="status-msg" role="status">
      감정을 불러오는 중입니다...
    </div>
    <div v-else-if="error" class="status-msg error-msg" role="alert">
      <p>{{ error }}</p>
      <button type="button" class="secondary-button" @click="fetchHistory">
        다시 시도
      </button>
    </div>
    <p v-else-if="history.length === 0" class="status-msg">
      {{
        activeTab === "received"
          ? "아직 받은 감정이 없습니다."
          : "아직 보낸 감정이 없습니다."
      }}
    </p>

    <section v-else class="emotion-grid" aria-label="감정 목록">
      <article v-for="item in history" :key="item.id" class="emotion-card">
        <div class="card-header">
          <div>
            <span class="badge">
              {{ activeTab === "received" ? "보낸 이" : "내가 보냄" }}
            </span>
            <span class="author">{{ item.anonymousName }}</span>
          </div>
          <time :datetime="item.createdAt">{{
            formatDate(item.createdAt)
          }}</time>
        </div>
        <h2 class="card-title">{{ item.title }}</h2>
        <p class="card-content">{{ item.content }}</p>

        <template v-if="activeTab === 'received'">
          <label :for="`note-${item.id}`" class="note-label">나만의 메모</label>
          <textarea
            :id="`note-${item.id}`"
            v-model="item.note"
            rows="3"
            maxlength="2000"
            placeholder="이 감정에 대한 내 생각을 기록해 보세요."
          />
        </template>
        <div class="card-actions">
          <button
            v-if="activeTab === 'received'"
            type="button"
            class="primary-button"
            :disabled="savingNoteId === item.id"
            @click="saveNote(item)"
          >
            {{ savingNoteId === item.id ? "저장 중..." : "메모 저장" }}
          </button>
          <router-link
            class="secondary-button"
            :to="`/emotion-history/${item.id}`"
          >
            토론 보기
          </router-link>
          <button
            v-if="activeTab === 'received'"
            type="button"
            class="secondary-button delete-button"
            :disabled="deletingId === item.id"
            @click="deleteHistory(item)"
          >
            {{ deletingId === item.id ? "삭제 중..." : "보관함에서 삭제" }}
          </button>
        </div>
      </article>
    </section>
  </main>
</template>

<script>
export default {
  name: "EmotionListView",
  data() {
    return {
      history: [],
      activeTab: "received",
      loading: true,
      savingNoteId: null,
      deletingId: null,
      error: "",
      actionError: "",
    };
  },
  mounted() {
    this.fetchHistory();
  },
  methods: {
    async selectTab(tab) {
      if (this.activeTab === tab) return;
      this.activeTab = tab;
      this.history = [];
      this.actionError = "";
      await this.fetchHistory();
    },
    async fetchHistory() {
      const token = window.localStorage.getItem("accessToken");
      if (!token) {
        await this.$router.replace("/login");
        return;
      }

      this.loading = true;
      this.error = "";
      try {
        const path =
          this.activeTab === "sent"
            ? "/api/emotion-history/sent"
            : "/api/emotion-history";
        const response = await fetch(path, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (await this.handleUnauthorized(response)) return;
        if (!response.ok) {
          throw new Error(
            await readResponseError(
              response,
              "받은 감정을 불러오지 못했습니다.",
            ),
          );
        }

        const history = await response.json();
        if (!Array.isArray(history)) {
          throw new Error("감정 기록 응답 형식이 올바르지 않습니다.");
        }
        this.history = history.map((item) => ({
          ...item,
          note: item.note || "",
        }));
      } catch (error) {
        this.error =
          error instanceof TypeError
            ? "서버에 연결할 수 없습니다. 네트워크와 서버 상태를 확인해 주세요."
            : error.message;
      } finally {
        this.loading = false;
      }
    },
    async saveNote(item) {
      const token = window.localStorage.getItem("accessToken");
      if (!token) {
        await this.$router.replace("/login");
        return;
      }

      this.savingNoteId = item.id;
      this.actionError = "";
      try {
        const response = await fetch(`/api/emotion-history/${item.id}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ note: item.note }),
        });
        if (await this.handleUnauthorized(response)) return;
        if (!response.ok) {
          throw new Error(
            await readResponseError(response, "메모 저장에 실패했습니다."),
          );
        }
        const updated = await response.json();
        item.note = updated.note;
      } catch (error) {
        this.actionError =
          error instanceof TypeError
            ? "서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요."
            : error.message;
      } finally {
        this.savingNoteId = null;
      }
    },
    async deleteHistory(item) {
      if (!window.confirm("이 감정과 연결된 토론을 보관함에서 삭제할까요?")) {
        return;
      }

      const token = window.localStorage.getItem("accessToken");
      if (!token) {
        await this.$router.replace("/login");
        return;
      }

      this.deletingId = item.id;
      this.actionError = "";
      try {
        const response = await fetch(`/api/emotion-history/${item.id}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        });
        if (await this.handleUnauthorized(response)) return;
        if (!response.ok) {
          throw new Error(
            await readResponseError(response, "감정 기록 삭제에 실패했습니다."),
          );
        }
        this.history = this.history.filter((record) => record.id !== item.id);
      } catch (error) {
        this.actionError =
          error instanceof TypeError
            ? "서버에 연결할 수 없습니다. 잠시 후 다시 시도해 주세요."
            : error.message;
      } finally {
        this.deletingId = null;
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
.list-container {
  max-width: 860px;
  margin: 40px auto;
  padding: 20px;
  color: #172033;
  text-align: left;
}
h1 {
  text-align: center;
}
.subtitle {
  max-width: 680px;
  margin: 0 auto 30px;
  color: #667085;
  line-height: 1.6;
  text-align: center;
}
.history-tabs {
  display: flex;
  justify-content: center;
  gap: 8px;
  margin-bottom: 24px;
}
.history-tabs button {
  padding: 9px 16px;
  border: 1px solid #d9deea;
  border-radius: 20px;
  background: white;
  color: #526074;
  cursor: pointer;
  font: inherit;
  font-size: 14px;
}
.history-tabs button.active {
  border-color: #5268d8;
  background: #5268d8;
  color: white;
}
.status-msg {
  margin-top: 50px;
  color: #667085;
  text-align: center;
}
.error-msg {
  color: #b42318;
}
.emotion-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(330px, 1fr));
  gap: 20px;
}
.emotion-card {
  padding: 20px;
  border: 1px solid #e4e8f0;
  border-radius: 12px;
  background: #fff;
  box-shadow: 0 4px 10px rgb(0 0 0 / 3%);
}
.card-header,
.card-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.card-header {
  margin-bottom: 14px;
  color: #7a8497;
  font-size: 12px;
}
.badge {
  margin-right: 7px;
  padding: 3px 6px;
  border-radius: 4px;
  background: #eef2ff;
  color: #4f46e5;
  font-weight: 700;
}
.author {
  color: #424b5d;
  font-weight: 600;
}
.card-title {
  margin: 0 0 8px;
  font-size: 18px;
}
.card-content {
  margin: 0 0 20px;
  color: #424b5d;
  line-height: 1.6;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.note-label {
  display: block;
  margin-bottom: 6px;
  color: #424b5d;
  font-size: 13px;
  font-weight: 650;
}
textarea {
  box-sizing: border-box;
  width: 100%;
  margin-bottom: 12px;
  padding: 10px;
  border: 1px solid #d9deea;
  border-radius: 7px;
  font: inherit;
  resize: vertical;
}
.card-actions {
  flex-wrap: wrap;
  justify-content: flex-end;
}
.primary-button,
.secondary-button {
  padding: 8px 11px;
  border: 0;
  border-radius: 6px;
  cursor: pointer;
  font: inherit;
  font-size: 13px;
  text-decoration: none;
}
.primary-button {
  background: #5268d8;
  color: white;
}
.secondary-button {
  background: #eef2ff;
  color: #4f46e5;
}
.delete-button {
  background: #fef3f2;
  color: #b42318;
}
.primary-button:disabled,
.secondary-button:disabled {
  cursor: wait;
  opacity: 0.6;
}
</style>
