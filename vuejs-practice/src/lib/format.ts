import type { ReportTarget } from "@/api/types";

export function dateTime(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : new Intl.DateTimeFormat("ko-KR", {
        month: "long",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }).format(date);
}
export function compactDateTime(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const pad = (number: number) => String(number).padStart(2, "0");
  const day = [date.getFullYear() % 100, date.getMonth() + 1, date.getDate()]
    .map(pad)
    .join(".");
  const time = [date.getHours(), date.getMinutes()].map(pad).join(":");
  return `${day} ${time}`;
}

export function relativeDate(value: string) {
  const days = Math.max(
    0,
    Math.floor((Date.now() - new Date(value).getTime()) / 86400000),
  );
  return days === 0 ? "오늘" : days === 1 ? "어제" : `${days}일 전`;
}
export const planName = {
  FREE: "무료",
  PREMIUM: "프리미엄",
  PREMIUM_PLUS: "프리미엄 플러스",
};
export const conversationLabel: Record<string, string> = {
  pending: "수락을 기다려요",
  accepted: "대화 중",
  rejected: "거절된 신청",
  canceled: "취소된 신청",
  closed: "마친 대화",
};
export const emotionTypes = [
  { id: "joy", name: "기쁨", face: "smile", color: "peach" },
  { id: "comfort", name: "위로가 필요해요", face: "cloud", color: "lavender" },
  { id: "heavy", name: "답답해요", face: "rain", color: "blue" },
  { id: "calm", name: "평온해요", face: "leaf", color: "sage" },
] as const;
export function emotionLabel(title: string) {
  const match = title.match(/^\[([^\]]+)\]\s*/);
  return {
    label: match?.[1] ?? "마음 한 조각",
    title: title.replace(/^\[[^\]]+\]\s*/, ""),
  };
}
export function safeImage(url?: string | null) {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" ? parsed.href : undefined;
  } catch {
    return undefined;
  }
}
export function safeRedirect(path: unknown) {
  return typeof path === "string" &&
    path.startsWith("/") &&
    !path.startsWith("//") &&
    !path.startsWith("/login") &&
    !path.startsWith("/register")
    ? path
    : "/";
}

export const reportTargetLabels: Record<ReportTarget, string> = {
  user: "사용자",
  post: "게시글",
  emotion: "감정 글",
  comment: "감정 댓글",
  board_comment: "게시판 댓글",
  conversation: "1:1 대화",
};

export function reportReason(reason: string) {
  const labels: Record<string, string> = {
    harassment: "괴롭힘 · 모욕적인 내용",
    spam: "광고 · 반복 게시물",
    inappropriate: "부적절한 내용",
    privacy: "개인정보 노출",
    other: "그 밖의 사유",
  };
  return labels[reason] ?? reason;
}
export function deliveryFailure(reason: string) {
  const labels: Record<string, string> = {
    INSUFFICIENT_ELIGIBLE_RECIPIENTS:
      "지금 마음을 받을 수 있는 사람이 부족했어요.",
    SENDER_UNAVAILABLE: "발신 계정 상태가 변경되어 전달하지 못했어요.",
    RECIPIENT_UNAVAILABLE: "상대방의 수신 설정이나 연결 상태가 바뀌었어요.",
    RECEIVE_LIMIT_REACHED: "상대방이 지금 받을 수 있는 마음의 수를 채웠어요.",
    RECIPIENT_DISCONNECTED: "상대방의 연결이 끊겨 전달하지 못했어요.",
  };
  return (
    labels[reason] ??
    "일부 마음을 전달하지 못했어요. 잠시 후 다시 시도해 주세요."
  );
}
