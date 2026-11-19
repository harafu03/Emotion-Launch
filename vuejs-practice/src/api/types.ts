export interface PublicUser {
  userId: string;
  email: string;
  phoneNumber: string;
  createdAt: string;
  updatedAt: string;
}
export interface AuthResponse {
  accessToken: string;
  tokenType: "Bearer";
  expiresIn: number;
  user: PublicUser & { role: "user" | "admin" };
}
export interface Settings {
  nickname: string | null;
  profile_image_url: string | null;
  sender_public: boolean;
  receive_enabled: boolean;
  receive_level: "low" | "normal" | "high";
  notifications_enabled: boolean;
  notify_emotion_received: boolean;
  notify_comments: boolean;
  notify_conversations: boolean;
  account_public: boolean;
}
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
export type BoardType = "anonymous" | "general";
export interface Post {
  id: number;
  type: BoardType;
  title: string;
  content: string;
  authorName: string;
  author?: string;
  isMine: boolean;
  createdAt: string;
  updatedAt: string;
}
export interface Comment {
  id: number;
  parentId?: number | null;
  content: string | null;
  authorName: string;
  isMine: boolean;
  deleted?: boolean;
  createdAt: string;
  updatedAt: string;
}
export type Plan = "FREE" | "PREMIUM" | "PREMIUM_PLUS";
export interface Subscription {
  plan: Plan;
  maxRecipients: number;
  cooldownSeconds: number;
  status: string;
  startsAt: string | null;
  endsAt: string | null;
}
export interface Payment {
  id: number;
  plan: Plan;
  status: "simulated";
  amount: number;
  provider: string;
  startsAt: string;
  endsAt: string;
  createdAt: string;
}
export interface FireInput {
  requestId: string;
  recipientCount: number;
  title: string;
  content: string;
}
export interface FireResult {
  dispatchId: number;
  emotionId: number;
  status: "processing" | "completed";
  requestedCount: number;
  deliveredCount: number;
  failedCount: number;
  pendingCount: number;
  failureReasons: string[];
  nextAvailableAt: string | null;
}
export interface EmotionSummary {
  id: number;
  title: string;
  content: string;
  anonymousName: string;
  createdAt: string;
  archivedAt?: string | null;
  status?: "sent" | "read";
  deliveredAt?: string | null;
  readAt?: string | null;
  recipientRecordId?: number;
}
export interface Delivery {
  recipientRecordId: number;
  status: "pending" | "sent" | "read" | "failed";
  deliveredAt: string | null;
  readAt: string | null;
  failureReason: string | null;
}
export interface EmotionDetail {
  emotion: EmotionSummary;
  deliveries?: Delivery[];
  dispatchId?: number;
  status?: string;
  deliveredAt?: string | null;
  readAt?: string | null;
  archivedAt?: string | null;
  note?: string | null;
}
export type ConversationStatus =
  "pending" | "accepted" | "rejected" | "canceled" | "closed";
export interface Conversation {
  id: number;
  emotionId: number;
  status: ConversationStatus;
  isRequester: boolean;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
  retryAfter: string | null;
  lastMessageAt: string | null;
}
export type ConversationAction = "accept" | "reject" | "cancel" | "close";
export interface Message {
  id: number;
  conversationId: number;
  content: string;
  isMine: boolean;
  readAt: string | null;
  createdAt: string;
  requestId: string;
}
export interface IncomingEmotion {
  id: number;
  emotionId: number;
  recipientId: number;
  eventId: string;
  anonymousName: string;
  title: string;
  content: string;
  createdAt: string;
}
export type ReportTarget =
  "user" | "post" | "emotion" | "comment" | "board_comment" | "conversation";
export interface Report {
  id: number;
  targetType: ReportTarget;
  targetId: string;
  status: string;
  reason: string;
  resolutionReason: string | null;
  createdAt: string;
}
export interface Block {
  id: number;
  blockedUserId: string;
  createdAt: string;
}
export interface Reactions {
  counts: { reactionType: string; count: number }[];
  myReaction: string | null;
}
