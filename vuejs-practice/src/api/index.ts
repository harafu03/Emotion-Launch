import { api, json } from "./client";
import type {
  AuthResponse,
  Block,
  BoardType,
  Comment,
  Conversation,
  ConversationAction,
  EmotionDetail,
  EmotionSummary,
  FireInput,
  FireResult,
  Message,
  Page,
  Payment,
  Plan,
  Post,
  PublicUser,
  Reactions,
  Report,
  ReportTarget,
  Settings,
  Subscription,
} from "./types";
export const query = (value: Record<string, string | number | undefined>) => {
  const params = new URLSearchParams();
  for (const [key, item] of Object.entries(value))
    if (item !== undefined && item !== "") params.set(key, String(item));
  return params.toString();
};
export const authApi = {
  login: (identifier: string, password: string) =>
    api<AuthResponse>(
      "/users/login",
      { method: "POST", body: json({ identifier, password }) },
      false,
    ),
  register: (body: {
    userId: string;
    email: string;
    phone_number: string;
    password: string;
  }) =>
    api<PublicUser>(
      "/users/register",
      { method: "POST", body: json(body) },
      false,
    ),
  emailAvailable: (email: string) =>
    api<{ email: string; available: boolean }>(
      `/users/email-availability?${query({ email })}`,
      {},
      false,
    ),
  me: () => api<PublicUser>("/users/me"),
  update: (body: { email?: string; phone_number?: string }) =>
    api<PublicUser>("/users/me", { method: "PATCH", body: json(body) }),
  logout: () => api("/users/logout", { method: "POST" }),
  remove: (password: string) =>
    api("/users/me", { method: "DELETE", body: json({ password }) }),
};
export const settingsApi = {
  get: () => api<Settings>("/users/settings"),
  update: (body: Partial<Settings>) =>
    api<Settings>("/users/settings", { method: "PATCH", body: json(body) }),
  profile: (id: string) =>
    api<Pick<Settings, "nickname" | "profile_image_url">>(
      `/users/${encodeURIComponent(id)}/public-profile`,
      {},
      false,
    ),
};
export const boardsApi = {
  list: (type: BoardType, page = 1, search = "") =>
    api<Page<Post>>(`/boards?${query({ type, page, search, limit: 12 })}`),
  get: (id: number) => api<Post>(`/boards/${id}`),
  create: (body: { type: BoardType; title: string; content: string }) =>
    api<Post>("/boards", { method: "POST", body: json(body) }),
  update: (id: number, body: { title: string; content: string }) =>
    api<Post>(`/boards/${id}`, { method: "PATCH", body: json(body) }),
  remove: (id: number) => api(`/boards/${id}`, { method: "DELETE" }),
  comments: (id: number, page = 1) =>
    api<Page<Comment>>(`/boards/${id}/comments?${query({ page, limit: 20 })}`),
  comment: (id: number, content: string) =>
    api<Comment>(`/boards/${id}/comments`, {
      method: "POST",
      body: json({ content }),
    }),
  editComment: (id: number, cid: number, content: string) =>
    api<Comment>(`/boards/${id}/comments/${cid}`, {
      method: "PATCH",
      body: json({ content }),
    }),
  deleteComment: (id: number, cid: number) =>
    api(`/boards/${id}/comments/${cid}`, { method: "DELETE" }),
};
export const emotionsApi = {
  fire: (body: FireInput) =>
    api<FireResult>("/emotions/fire", { method: "POST", body: json(body) }),
  result: (id: number) => api<FireResult>(`/emotions/dispatches/${id}`),
  list: (direction: "sent" | "received", page = 1, folder = "all") =>
    api<Page<EmotionSummary>>(
      `/emotions/${direction}?${query({ page, limit: 12, folder })}`,
    ),
  get: (id: number) => api<EmotionDetail>(`/emotions/${id}`),
  read: (id: number) =>
    api<EmotionDetail>(`/emotions/${id}/read`, { method: "POST" }),
  archive: (id: number, direction: "sent" | "received", archived: boolean) =>
    api(`/emotions/${direction}/${id}/archive`, {
      method: "PATCH",
      body: json({ archived }),
    }),
  remove: (id: number, direction: "sent" | "received") =>
    api(`/emotions/${direction}/${id}`, { method: "DELETE" }),
  comments: (id: number, page = 1) =>
    api<Page<Comment>>(
      `/emotions/${id}/comments?${query({ page, limit: 20 })}`,
    ),
  comment: (id: number, content: string, parentId?: number) =>
    api<Comment>(`/emotions/${id}/comments`, {
      method: "POST",
      body: json({ content, parentId }),
    }),
  editComment: (id: number, cid: number, content: string) =>
    api<Comment>(`/emotions/${id}/comments/${cid}`, {
      method: "PATCH",
      body: json({ content }),
    }),
  deleteComment: (id: number, cid: number) =>
    api(`/emotions/${id}/comments/${cid}`, { method: "DELETE" }),
  reactions: (id: number) => api<Reactions>(`/emotions/${id}/reactions`),
  react: (id: number, reactionType: string) =>
    api<Reactions>(`/emotions/${id}/reactions`, {
      method: "POST",
      body: json({ reactionType }),
    }),
  unreact: (id: number) =>
    api<Reactions>(`/emotions/${id}/reactions`, { method: "DELETE" }),
};
export const chatsApi = {
  list: (page = 1) =>
    api<Page<Conversation>>(`/conversations?${query({ page, limit: 20 })}`),
  get: (id: number) => api<Conversation>(`/conversations/${id}`),
  request: (emotionId: number, commentId: number) =>
    api<Conversation>(`/conversations/emotion/${emotionId}`, {
      method: "POST",
      body: json({ commentId }),
    }),
  action: (id: number, action: ConversationAction) =>
    api<Conversation>(`/conversations/${id}`, {
      method: "PATCH",
      body: json({ action }),
    }),
  messages: (id: number, page = 1) =>
    api<Page<Message>>(
      `/conversations/${id}/messages?${query({ page, limit: 30 })}`,
    ),
  send: (id: number, content: string, requestId: string) =>
    api<Message>(`/conversations/${id}/messages`, {
      method: "POST",
      body: json({ content, requestId }),
    }),
  read: (id: number) => api(`/conversations/${id}/read`, { method: "POST" }),
};
export const subscriptionApi = {
  get: () => api<Subscription>("/subscriptions/me"),
  payments: (page = 1) =>
    api<Page<Payment>>(`/subscriptions/payments?${query({ page, limit: 10 })}`),
  devChange: (plan: Plan) =>
    api<Subscription>("/subscriptions/dev/change", {
      method: "POST",
      body: json({ plan, days: 30 }),
    }),
};
export const safetyApi = {
  report: (
    targetType: ReportTarget,
    targetId: string | number,
    reason: string,
    description = "",
  ) =>
    api("/safety/reports", {
      method: "POST",
      body: json({
        targetType,
        targetId: String(targetId),
        reason,
        description,
      }),
    }),
  reports: (page = 1) =>
    api<Page<Report>>(`/safety/reports?${query({ page, limit: 10 })}`),
  blocks: (page = 1) =>
    api<Page<Block>>(`/safety/blocks?${query({ page, limit: 10 })}`),
  block: (id: string) =>
    api(`/safety/blocks/${encodeURIComponent(id)}`, { method: "POST" }),
  unblock: (id: string) =>
    api(`/safety/blocks/${encodeURIComponent(id)}`, { method: "DELETE" }),
};

export const temperatureApi = {
  get: () => api<{ value: number | null }>("/users/temperature"),
  update: (value: number) =>
    api<{ value: number }>("/users/temperature", {
      method: "PATCH",
      body: json({ value }),
    }),
};
