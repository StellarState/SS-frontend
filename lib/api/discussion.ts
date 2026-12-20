/**
 * Invoice discussion threads over the API (#829).
 *
 *   GET    /invoices/:id/discussions
 *   POST   /invoices/:id/discussions                                { title, content }
 *   POST   /invoices/:id/discussions/:threadId/comments             { content }
 *   PATCH  /invoices/:id/discussions/:threadId/comments/:commentId  { content }
 *   DELETE /invoices/:id/discussions/:threadId/comments/:commentId
 *   POST   /invoices/:id/discussions/:threadId/resolve              { resolved }
 *   POST   /invoices/:id/discussions/:threadId/comments/:commentId/report { reason }
 *
 * Threads are shared account data: loading and posting go through the backend
 * so every participant sees the same replies, and edit/delete are restricted
 * to the comment author by the server.
 */

import type {
  DiscussionComment,
  DiscussionThread,
} from "@/lib/discussion";
import { apiClient, ApiError } from "./shared";

function toComment(raw: unknown): DiscussionComment {
  const value = (raw ?? {}) as Record<string, unknown>;
  return {
    id: String(value.id ?? ""),
    threadId: String(value.threadId ?? value.thread_id ?? ""),
    invoiceId: String(value.invoiceId ?? value.invoice_id ?? ""),
    authorAddress: String(value.authorAddress ?? value.author_address ?? ""),
    authorName:
      typeof value.authorName === "string"
        ? value.authorName
        : typeof value.author_name === "string"
          ? value.author_name
          : undefined,
    isIssuer: Boolean(value.isIssuer ?? value.is_issuer),
    content: typeof value.content === "string" ? value.content : "",
    createdAt:
      typeof value.createdAt === "string"
        ? value.createdAt
        : typeof value.created_at === "string"
          ? value.created_at
          : new Date(0).toISOString(),
    isReported: Boolean(value.isReported ?? value.is_reported),
    moderationStatus:
      value.moderationStatus === "pending_review" ||
      value.moderation_status === "pending_review"
        ? "pending_review"
        : value.moderationStatus === "rejected" ||
            value.moderation_status === "rejected"
          ? "rejected"
          : "approved",
    reportReason:
      typeof value.reportReason === "string"
        ? value.reportReason
        : typeof value.report_reason === "string"
          ? value.report_reason
          : undefined,
  };
}

function toThread(raw: unknown): DiscussionThread {
  const value = (raw ?? {}) as Record<string, unknown>;
  const comments = Array.isArray(value.comments) ? value.comments.map(toComment) : [];
  return {
    id: String(value.id ?? ""),
    invoiceId: String(value.invoiceId ?? value.invoice_id ?? ""),
    title: typeof value.title === "string" ? value.title : "",
    authorAddress: String(value.authorAddress ?? value.author_address ?? ""),
    isResolved: Boolean(value.isResolved ?? value.is_resolved),
    resolvedAt:
      typeof value.resolvedAt === "string"
        ? value.resolvedAt
        : typeof value.resolved_at === "string"
          ? value.resolved_at
          : undefined,
    resolvedBy:
      typeof value.resolvedBy === "string"
        ? value.resolvedBy
        : typeof value.resolved_by === "string"
          ? value.resolved_by
          : undefined,
    createdAt:
      typeof value.createdAt === "string"
        ? value.createdAt
        : typeof value.created_at === "string"
          ? value.created_at
          : new Date(0).toISOString(),
    comments,
  };
}

function path(invoiceId: string, ...segments: string[]): string {
  return [
    "",
    "invoices",
    encodeURIComponent(invoiceId),
    "discussions",
    ...segments.map(encodeURIComponent),
  ].join("/");
}

export async function fetchInvoiceDiscussions(
  invoiceId: string,
  signal?: AbortSignal,
): Promise<DiscussionThread[]> {
  const payload = await apiClient.get<{ items?: unknown[]; threads?: unknown[] }>(
    path(invoiceId),
    { credentials: "include", cache: "no-store", signal },
  );
  const rows = payload.items ?? payload.threads ?? [];
  return Array.isArray(rows) ? rows.map(toThread) : [];
}

export async function createDiscussionThread(
  invoiceId: string,
  input: { title: string; content: string },
): Promise<DiscussionThread> {
  const payload = await apiClient.post<unknown>(
    path(invoiceId),
    { title: input.title, content: input.content },
    { credentials: "include" },
  );
  return toThread(payload);
}

export async function addDiscussionComment(
  invoiceId: string,
  threadId: string,
  content: string,
): Promise<DiscussionComment> {
  const payload = await apiClient.post<unknown>(
    path(invoiceId, threadId, "comments"),
    { content },
    { credentials: "include" },
  );
  return toComment(payload);
}

export async function editDiscussionComment(
  invoiceId: string,
  threadId: string,
  commentId: string,
  content: string,
): Promise<DiscussionComment> {
  try {
    const payload = await apiClient.patch<unknown>(
      path(invoiceId, threadId, "comments", commentId),
      { content },
      { credentials: "include" },
    );
    return toComment(payload);
  } catch (error) {
    if (error instanceof ApiError && error.status === 403) {
      throw new ApiError(403, "Only the author can edit this comment");
    }
    throw error;
  }
}

export async function deleteDiscussionComment(
  invoiceId: string,
  threadId: string,
  commentId: string,
): Promise<void> {
  try {
    await apiClient.delete<void>(
      path(invoiceId, threadId, "comments", commentId),
      { credentials: "include", parseAs: "void" },
    );
  } catch (error) {
    if (error instanceof ApiError && error.status === 403) {
      throw new ApiError(403, "Only the author can delete this comment");
    }
    throw error;
  }
}

export async function setDiscussionResolved(
  invoiceId: string,
  threadId: string,
  resolved: boolean,
): Promise<DiscussionThread> {
  const payload = await apiClient.post<unknown>(
    path(invoiceId, threadId, "resolve"),
    { resolved },
    { credentials: "include" },
  );
  return toThread(payload);
}

export async function reportDiscussionComment(
  invoiceId: string,
  threadId: string,
  commentId: string,
  reason: string,
): Promise<void> {
  await apiClient.post<void>(
    path(invoiceId, threadId, "comments", commentId, "report"),
    { reason },
    { credentials: "include", parseAs: "void" },
  );
}
