import { api, json } from "./client";
import type { Page, ReportTarget } from "./types";

export type AdminCollection =
  | "reports"
  | "users"
  | "conversations"
  | "board-comments"
  | "emotion-comments"
  | "history-comments"
  | "boards"
  | "posts"
  | "emotions"
  | "emotion-history";

export type AdminRow = Record<string, string | number | boolean | null>;

export interface AdminReportTarget {
  targetType: ReportTarget;
  targetId: string;
  reason: string;
  description: string | null;
  target: AdminRow | null;
}

export type ReviewStatus = "reviewing" | "resolved" | "rejected";

export const adminApi = {
  list(
    collection: AdminCollection,
    page: number,
    signal: AbortSignal,
    search = "",
  ) {
    const path =
      collection === "reports" ? "reports" : `dashboard/${collection}`;
    const query = new URLSearchParams({ page: String(page) });
    if (collection === "users" && search) query.set("search", search);
    return api<Page<AdminRow>>(`/admin/${path}?${query}`, {
      signal,
    });
  },
  messages(id: number, page: number, signal: AbortSignal) {
    return api<Page<AdminRow>>(
      `/admin/conversations/${id}/messages?page=${page}`,
      { signal },
    );
  },
  reportTarget(id: number) {
    return api<AdminReportTarget>(`/admin/reports/${id}/target`);
  },
  review(id: number, status: ReviewStatus, resolutionReason: string) {
    return api<{ accountSuspended: boolean }>(`/admin/reports/${id}`, {
      method: "PATCH",
      body: json({ status, resolutionReason }),
    });
  },
  revokeSessions(userId: string) {
    return api(`/admin/users/${encodeURIComponent(userId)}/revoke-sessions`, {
      method: "POST",
    });
  },
  suspendUser(userId: string) {
    return api(`/admin/users/${encodeURIComponent(userId)}/suspend`, {
      method: "PATCH",
    });
  },
  reactivateUser(userId: string) {
    return api(`/admin/users/${encodeURIComponent(userId)}/reactivate`, {
      method: "PATCH",
    });
  },
};
