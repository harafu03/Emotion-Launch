import { defineStore } from "pinia";
import { ref, shallowRef } from "vue";
import { io, type Socket } from "socket.io-client";
import type { Conversation, IncomingEmotion, Message } from "@/api/types";
import { refreshSession } from "@/api/client";
import { useSessionStore } from "./session";
import { useUiStore } from "./ui";
export const useRealtimeStore = defineStore("realtime", () => {
  const socket = shallowRef<Socket | null>(null);
  const status = ref<"connecting" | "connected" | "offline">("offline");
  const conversationRevision = ref(0);
  const onlineCount = ref<number | null>(null);
  const incoming = ref<IncomingEmotion[]>([]);
  const revision = ref(0);
  const lastMessage = shallowRef<Message | null>(null);
  const lastRead = shallowRef<{
    conversationId: number;
    readAt: string;
  } | null>(null);
  const seen = new Set<string>();
  const seenOrder: string[] = [];
  let heartbeat: number | undefined;
  let refreshing = false;
  function stopHeartbeat() {
    window.clearInterval(heartbeat);
    heartbeat = undefined;
  }
  function connect(token: string) {
    if (socket.value) {
      if (
        socket.value.auth &&
        (socket.value.auth as Record<string, string>).token === token &&
        socket.value.connected
      )
        return;
      socket.value.auth = { token };
      socket.value.disconnect().connect();
      status.value = "connecting";
      return;
    }
    status.value = "connecting";
    const client = io({
      auth: { token },
      transports: ["polling", "websocket"],
      reconnectionDelayMax: 5000,
      timeout: 10000,
    });
    socket.value = client;
    client.on(
      "presenceState",
      ({ heartbeatIntervalMs }: { heartbeatIntervalMs: number }) => {
        status.value = "connected";
        stopHeartbeat();
        heartbeat = window.setInterval(
          () => {
            if (client.connected) client.emit("heartbeat");
          },
          Math.max(1000, Math.min(heartbeatIntervalMs || 20000, 20000)),
        );
        client.emit("getOnlineCount");
        revision.value++;
      },
    );
    client.on("onlineCount", (value: { count: number }) => {
      if (Number.isInteger(value.count) && value.count >= 0)
        onlineCount.value = value.count;
    });
    client.on("disconnect", async (reason: string) => {
      status.value = "offline";
      onlineCount.value = null;
      stopHeartbeat();
      if (reason === "io server disconnect" && !refreshing) {
        refreshing = true;
        try {
          const renewed = await refreshSession();
          if (socket.value === client) connect(renewed.accessToken);
        } catch {
          /* the session store handles revoked credentials */
        } finally {
          refreshing = false;
        }
      }
    });
    client.on("connect_error", async (error: Error) => {
      status.value = "offline";
      if (error.message === "인증이 필요합니다." && !refreshing) {
        refreshing = true;
        try {
          await refreshSession();
        } catch {
          /* session and page APIs expose the error */
        } finally {
          refreshing = false;
        }
      }
    });
    client.on("receiveEmotion", (value: IncomingEmotion) => {
      if (!value.emotionId || !value.eventId || seen.has(value.eventId)) return;
      seen.add(value.eventId);
      seenOrder.push(value.eventId);
      if (seenOrder.length > 1000) seen.delete(seenOrder.shift()!);
      const settings = useSessionStore().settings;
      if (
        settings &&
        (!settings.notifications_enabled || !settings.notify_emotion_received)
      ) {
        revision.value++;
        return;
      }
      incoming.value.push(value);
      if (incoming.value.length > 10) incoming.value.shift();
      revision.value++;
    });
    client.on("conversationRequest", (value: Conversation) => {
      conversationRevision.value++;
      revision.value++;
      if (
        useSessionStore().settings?.notifications_enabled === false ||
        useSessionStore().settings?.notify_conversations === false
      )
        return;
      useUiStore().toast(
        "새로운 대화 신청이 도착했어요.",
        "info",
        `/chats/${value.id}`,
      );
    });
    client.on("conversationUpdated", (value: Conversation) => {
      conversationRevision.value++;
      revision.value++;
      if (
        useSessionStore().settings?.notifications_enabled === false ||
        useSessionStore().settings?.notify_conversations === false
      )
        return;
      useUiStore().toast(
        value.status === "accepted"
          ? "대화 신청이 수락되었어요."
          : "대화 신청 상태가 바뀌었어요.",
        "info",
        `/chats/${value.id}`,
      );
    });
    client.on("conversationMessage", (value: Message) => {
      lastMessage.value = value;
      revision.value++;
    });
    client.on(
      "conversationRead",
      (value: { conversationId: number; readAt: string }) => {
        lastRead.value = value;
      },
    );
  }
  function disconnect() {
    stopHeartbeat();
    socket.value?.removeAllListeners();
    socket.value?.disconnect();
    socket.value = null;
    status.value = "offline";
    onlineCount.value = null;
    incoming.value = [];
    lastMessage.value = null;
    lastRead.value = null;
    seen.clear();
    seenOrder.length = 0;
  }
  return {
    conversationRevision,
    status,
    onlineCount,
    incoming,
    revision,
    lastMessage,
    lastRead,
    connect,
    disconnect,
  };
});
