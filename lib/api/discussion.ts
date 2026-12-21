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
import { API_BASE, ApiError, readApiJson } from "./shared";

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

function url(invoiceId: string, ...path: string[]): string {
  return [
    API_BASE,
    "invoices",
    encodeURIComponent(invoiceId),
    "discussions",
    ...path.map(encodeURIComponent),
  ].join("/");
}

export async function fetchInvoiceDiscussions(
  invoiceId: string,
): Promise<DiscussionThread[]> {
  const res = await fetch(url(invoiceId), { credentials: "include", cache: "no-store" });
  if (!res.ok) throw new ApiError(res.status, "Failed to load discussions");
  const payload = await readApiJson<{ items?: unknown[]; threads?: unknown[] }>(res);
  const rows = payload.items ?? payload.threads ?? [];
  return Array.isArray(rows) ? rows.map(toThread) : [];
}

export async function createDiscussionThread(
  invoiceId: string,
  input: { title: string; content: string },
): Promise<DiscussionThread> {
  const res = await fetch(url(invoiceId), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ title: input.title, content: input.content }),
  });
  if (!res.ok) throw new ApiError(res.status, "Failed to post discussion");
  return toThread(await readApiJson<unknown>(res));
}

export async function addDiscussionComment(
  invoiceId: string,
  threadId: string,
  content: string,
): Promise<DiscussionComment> {
  const res = await fetch(url(invoiceId, threadId, "comments"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ content }),
  });
  if (!res.ok) throw new ApiError(res.status, "Failed to post reply");
  return toComment(await readApiJson<unknown>(res));
}

export async function editDiscussionComment(
  invoiceId: string,
  threadId: string,
  commentId: string,
  content: string,
): Promise<DiscussionComment> {
  const res = await fetch(url(invoiceId, threadId, "comments", commentId), {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ content }),
  });
  if (res.status === 403) throw new ApiError(403, "Only the author can edit this comment");
  if (!res.ok) throw new ApiError(res.status, "Failed to edit comment");
  return toComment(await readApiJson<unknown>(res));
}

export async function deleteDiscussionComment(
  invoiceId: string,
  threadId: string,
  commentId: string,
): Promise<void> {
  const res = await fetch(url(invoiceId, threadId, "comments", commentId), {
    method: "DELETE",
    credentials: "include",
  });
  if (res.status === 403) throw new ApiError(403, "Only the author can delete this comment");
  if (!res.ok) throw new ApiError(res.status, "Failed to delete comment");
}

export async function setDiscussionResolved(
  invoiceId: string,
  threadId: string,
  resolved: boolean,
): Promise<DiscussionThread> {
  const res = await fetch(url(invoiceId, threadId, "resolve"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ resolved }),
  });
  if (!res.ok) throw new ApiError(res.status, "Failed to update thread");
  return toThread(await readApiJson<unknown>(res));
}

export async function reportDiscussionComment(
  invoiceId: string,
  threadId: string,
  commentId: string,
  reason: string,
): Promise<void> {
  const res = await fetch(url(invoiceId, threadId, "comments", commentId, "report"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ reason }),
  });
  if (!res.ok) throw new ApiError(res.status, "Failed to report comment");
}
