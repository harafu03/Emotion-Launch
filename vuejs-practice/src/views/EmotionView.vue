<template>
  <div class="emotion-container">
    <h2>🚀 익명 감정 발사대</h2>
    <p class="subtitle">
      마음속 감정을 적어 발사하면, 접속 중인 누군가에게 랜덤으로 날아갑니다!
    </p>

    <!-- 감정 작성 폼 -->
    <div class="fire-form">
      <input
        v-model="form.anonymousName"
        placeholder="익명 닉네임 (예: 졸린 다람쥐)"
        maxlength="20"
      />
      <input
        v-model="form.title"
        placeholder="제목을 입력하세요"
        maxlength="50"
      />
      <textarea
        v-model="form.content"
        placeholder="오늘 어떤 감정을 느끼셨나요? 마음껏 적어주세요..."
        rows="5"
      ></textarea>

      <button class="fire-btn" :disabled="sending" @click="fireEmotion">
        {{ sending ? "전달 중..." : "감정 발사하기 🌌" }}
      </button>
      <p v-if="sendStatus" class="send-status" role="status">
        {{ sendStatus }}
        <router-link
          v-if="sentHistoryId"
          :to="`/emotion-history/${sentHistoryId}`"
        >
          토론에 참여하기
        </router-link>
      </p>
      <p v-if="connectionError" class="send-error" role="alert">
        {{ connectionError }}
      </p>
    </div>

    <!-- 실시간으로 나에게 감정이 꽂혔을 때 뜨는 팝업 모달 -->
    <div v-if="incomingEmotion" class="popup-overlay">
      <div class="popup-card">
        <h3>✨ 누군가로부터 감정이 도착했습니다!</h3>
        <div class="emotion-meta">
          <span
            ><strong>보낸이:</strong> {{ incomingEmotion.anonymousName }}</span
          >
        </div>
        <h4 class="emotion-title">{{ incomingEmotion.title }}</h4>
        <p class="emotion-content">{{ incomingEmotion.content }}</p>

        <div class="popup-actions">
          <router-link
            class="discussion-link"
            :to="`/emotion-history/${incomingEmotion.id}`"
          >
            감정에 답글 남기기
          </router-link>
          <button class="close-btn" @click="incomingEmotion = null">
            확인 완료
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import { connectSocket } from "@/socket";

export default {
  name: "EmotionView",
  data() {
    return {
      socket: null,
      form: {
        anonymousName: "",
        title: "",
        content: "",
      },
      incomingEmotion: null, // 실시간으로 수신된 랜덤 감정 데이터
      sending: false,
      sendStatus: "",
      sentHistoryId: null,
      connectionError: "",
      socketHandlers: null,
    };
  },
  mounted() {
    const token = window.localStorage.getItem("accessToken");
    this.socket = connectSocket(token);
    this.socketHandlers = {
      receiveEmotion: (data) => {
        this.incomingEmotion = data;
      },
      emotionSent: ({ historyId }) => {
        this.sending = false;
        this.sentHistoryId = historyId;
        this.sendStatus = "감정이 전달되고 보관함에 저장되었습니다.";
        this.form.title = "";
        this.form.content = "";
      },
      notice: (result) => {
        this.sending = false;
        this.sendStatus = result.message;
      },
      connect_error: () => {
        this.connectionError = "실시간 연결에 실패했습니다. 다시 접속해 주세요.";
      },
      disconnect: () => {
        if (this.sending) {
          this.sending = false;
          this.sendStatus = "연결이 끊겼습니다. 전달 여부를 확인해 주세요.";
        }
      },
    };
    for (const [event, handler] of Object.entries(this.socketHandlers)) {
      this.socket.on(event, handler);
    }
  },
  methods: {
    fireEmotion() {
      if (this.sending) return;
      if (!this.form.anonymousName.trim()) {
        alert("익명 닉네임을 입력해주세요!");
        return;
      }
      if (!this.form.title.trim() || !this.form.content.trim()) {
        alert("제목과 내용을 모두 입력해주세요!");
        return;
      }

      if (!this.socket?.connected) {
        this.connectionError = "실시간 서버에 연결되지 않았습니다.";
        return;
      }

      this.connectionError = "";
      this.sendStatus = "다른 사용자에게 전달하는 중...";
      this.sentHistoryId = null;
      this.sending = true;
      this.socket.emit("fireEmotion", this.form);
    },
  },
  unmounted() {
    if (this.socket && this.socketHandlers) {
      for (const [event, handler] of Object.entries(this.socketHandlers)) {
        this.socket.off(event, handler);
      }
    }
  },
};
</script>

<style scoped>
.emotion-container {
  max-width: 600px;
  margin: 40px auto;
  padding: 20px;
  font-family: "Segoe UI", Tahoma, Geneva, Verdana, sans-serif;
  text-align: center;
}
.subtitle {
  color: #666;
  margin-bottom: 25px;
}
.send-status,
.send-error {
  margin: 0;
  color: #5268d8;
  font-size: 13px;
}
.send-error {
  color: #b42318;
}
.fire-form {
  display: flex;
  flex-direction: column;
  gap: 15px;
  background: #f9f9f9;
  padding: 25px;
  border-radius: 12px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05);
}
.fire-form input,
.fire-form textarea {
  padding: 12px;
  border: 1px solid #ddd;
  border-radius: 8px;
  font-size: 14px;
}
.fire-btn {
  background: linear-gradient(135deg, #6e8efb, #a777e3);
  color: white;
  border: none;
  padding: 14px;
  font-size: 16px;
  font-weight: bold;
  border-radius: 8px;
  cursor: pointer;
  transition: opacity 0.2s;
}
.fire-btn:hover {
  opacity: 0.9;
}
.fire-btn:disabled {
  cursor: wait;
  opacity: 0.65;
}

/* 팝업 모달 스타일 */
.popup-overlay {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 1000;
}
.popup-card {
  background: white;
  width: 90%;
  max-width: 450px;
  padding: 30px;
  border-radius: 16px;
  box-shadow: 0 10px 25px rgba(0, 0, 0, 0.2);
  text-align: left;
  animation: popIn 0.3s ease-out;
}
.popup-card h3 {
  color: #ff6b6b;
  margin-top: 0;
  text-align: center;
}
.emotion-meta {
  font-size: 13px;
  color: #888;
  margin-bottom: 10px;
  border-bottom: 1px solid #eee;
  padding-bottom: 8px;
}
.emotion-title {
  font-size: 18px;
  color: #333;
  margin: 10px 0;
}
.emotion-content {
  background: #fff8f8;
  padding: 15px;
  border-radius: 8px;
  color: #555;
  line-height: 1.5;
  min-height: 80px;
}
.close-btn {
  width: 100%;
  margin-top: 20px;
  background: #333;
  color: white;
  border: none;
  padding: 10px;
  border-radius: 6px;
  cursor: pointer;
}
.discussion-link {
  display: block;
  margin-top: 20px;
  color: #5268d8;
  font-weight: 600;
  text-align: center;
  text-decoration: none;
}
.popup-actions .close-btn {
  margin-top: 12px;
}
@keyframes popIn {
  0% {
    transform: scale(0.8);
    opacity: 0;
  }
  100% {
    transform: scale(1);
    opacity: 1;
  }
}
</style>
