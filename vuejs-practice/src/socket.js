import { io } from "socket.io-client";

let socket = null;

export function connectSocket(token) {
  if (!socket) {
    socket = io({
      path: "/socket.io/",
      transports: ["polling", "websocket"],
      auth: { token },
    });
  }

  return socket;
}

export function disconnectSocket() {
  if (!socket) return;
  socket.disconnect();
  socket = null;
}
