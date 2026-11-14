<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { isLoggedIn } from "@/auth";
import { connectSocket, disconnectSocket } from "@/socket";

const route = useRoute();
const onlineCount = ref(null);
const shouldConnect = computed(
  () =>
    isLoggedIn.value &&
    !route.meta.guestOnly &&
    Boolean(window.localStorage.getItem("accessToken")),
);

let socket = null;
let onlineCountTimer = null;
let socketHandlers = null;

function stopOnlineCount() {
  if (onlineCountTimer) {
    window.clearInterval(onlineCountTimer);
    onlineCountTimer = null;
  }
  if (socket) {
    if (socketHandlers) {
      for (const [event, handler] of Object.entries(socketHandlers)) {
        socket.off(event, handler);
      }
      socketHandlers = null;
    }
    disconnectSocket();
    socket = null;
  }
  onlineCount.value = null;
}

function syncOnlineCountConnection() {
  if (!shouldConnect.value) {
    stopOnlineCount();
    return;
  }
  if (socket) return;

  const token = window.localStorage.getItem("accessToken");
  socket = connectSocket(token);

  const requestOnlineCount = () => socket?.emit("getOnlineCount");
  const startCountUpdates = () => {
    requestOnlineCount();
    if (onlineCountTimer) window.clearInterval(onlineCountTimer);
    onlineCountTimer = window.setInterval(requestOnlineCount, 10_000);
  };
  socketHandlers = {
    connect: startCountUpdates,
    onlineCount: (result) => {
      if (Number.isInteger(result?.count) && result.count >= 0) {
        onlineCount.value = result.count;
      }
    },
    disconnect: () => {
      if (onlineCountTimer) {
        window.clearInterval(onlineCountTimer);
        onlineCountTimer = null;
      }
      onlineCount.value = null;
    },
  };
  for (const [event, handler] of Object.entries(socketHandlers)) {
    socket.on(event, handler);
  }
  if (socket.connected) startCountUpdates();
}

watch(shouldConnect, syncOnlineCountConnection);
onMounted(syncOnlineCountConnection);
onUnmounted(stopOnlineCount);
</script>

<template>
  <nav v-if="isLoggedIn" class="app-nav">
    <div class="nav-content">
      <div class="nav-links">
        <router-link to="/" class="nav-item">🏠 홈</router-link>
        <router-link to="/emotion" class="nav-item">🚀 감정 발사</router-link>
        <router-link to="/emotion-list" class="nav-item"
          >📚 감정 보관함</router-link
        >
      </div>
      <div class="online-count" role="status" aria-live="polite">
        <span class="online-indicator"></span>
        {{
          onlineCount === null
            ? "접속자 확인 중"
            : `실시간 접속자 ${onlineCount}명`
        }}
      </div>
    </div>
  </nav>

  <!-- 페이지 내용이 렌더링되는 영역 -->
  <router-view />
</template>

<style>
/* 기존 작성하신 스타일 그대로 유지 */
#app {
  font-family: "Segoe UI", Tahoma, Geneva, Verdana, sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  text-align: center;
  color: #2c3e50;
  margin: 0;
  padding: 0;
}

.app-nav {
  background-color: #ffffff;
  padding: 15px 20px;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.05);
  margin-bottom: 20px;
}

.nav-content {
  width: min(100%, 1100px);
  margin: 0 auto;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 20px;
}

.nav-links {
  display: flex;
  gap: 12px;
  background: #f1f3f5;
  padding: 6px;
  border-radius: 30px;
}

.online-count {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #475467;
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
}

.online-indicator {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #12b76a;
  box-shadow: 0 0 0 3px rgb(18 183 106 / 12%);
}

.nav-item {
  text-decoration: none;
  font-weight: 600;
  color: #495057;
  padding: 8px 18px;
  border-radius: 20px;
  transition: all 0.2s ease-in-out;
  font-size: 14px;
}

.nav-item:hover {
  color: #6e8efb;
  background-color: rgba(255, 255, 255, 0.6);
}

.nav-item.router-link-exact-active {
  color: #ffffff;
  background: linear-gradient(135deg, #6e8efb, #a777e3);
  box-shadow: 0 4px 10px rgba(110, 142, 251, 0.3);
}

@media (max-width: 640px) {
  .nav-content {
    align-items: flex-start;
    flex-direction: column;
    gap: 12px;
  }

  .nav-links {
    max-width: 100%;
    overflow-x: auto;
  }
}
</style>
