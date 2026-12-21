/**
 * Private notes and tags API client (#777).
 *
 *   GET /invoices/:id/notes       -> { body, tags, version, updated_at }   (404 = no note yet)
 *   PUT /invoices/:id/notes       { body, tags, base_version }
 *                                 -> 200 note | 409 { current: note } when base_version is stale
 *   GET /me/invoice-notes         -> { items: [{ invoice_id, has_note, tags }] }
 *
 * All three are authenticated and scoped to the caller; nothing here is ever
 * requested for another user's notes.
 */

import {
  EMPTY_NOTE,
  type InvoiceNote,
  type NoteIndex,
} from "@/lib/invoiceNotes";
import { apiClient, ApiError, isNotFound } from "./shared";

function toNote(invoiceId: string, raw: unknown): InvoiceNote {
  const value = (raw ?? {}) as Record<string, unknown>;
  return {
    invoiceId,
    body: typeof value.body === "string" ? value.body : "",
    tags: Array.isArray(value.tags)
      ? value.tags.filter((t): t is string => typeof t === "string")
      : [],
    version: typeof value.version === "number" ? value.version : 0,
    updatedAt:
      typeof value.updated_at === "string"
        ? value.updated_at
        : typeof value.updatedAt === "string"
          ? value.updatedAt
          : null,
  };
}

export class NoteConflictError extends ApiError {
  constructor(readonly current: InvoiceNote) {
    super(409, "The note was changed elsewhere.", { code: "CONFLICT" });
    this.name = "NoteConflictError";
  }
}

const notePath = (invoiceId: string) =>
  `/invoices/${encodeURIComponent(invoiceId)}/notes`;

export async function fetchInvoiceNote(
  invoiceId: string,
  signal?: AbortSignal,
): Promise<InvoiceNote> {
  try {
    const payload = await apiClient.get<unknown>(notePath(invoiceId), {
      credentials: "include",
      cache: "no-store",
      signal,
    });
    return toNote(invoiceId, payload);
  } catch (error) {
    if (isNotFound(error)) return EMPTY_NOTE(invoiceId);
    throw error;
  }
}

export async function saveInvoiceNote(
  invoiceId: string,
  input: { body: string; tags: string[]; baseVersion: number },
): Promise<InvoiceNote> {
  try {
    const payload = await apiClient.put<unknown>(
      notePath(invoiceId),
      {
        body: input.body,
        tags: input.tags,
        base_version: input.baseVersion,
      },
      { credentials: "include" },
    );
    return toNote(invoiceId, payload);
  } catch (error) {
    if (error instanceof ApiError && error.status === 409) {
      const details = (error.details ?? {}) as { current?: unknown };
      throw new NoteConflictError(toNote(invoiceId, details.current));
    }
    throw error;
  }
}

export async function fetchNoteIndex(signal?: AbortSignal): Promise<NoteIndex> {
  try {
    const payload = await apiClient.get<{ items?: unknown[] }>("/me/invoice-notes", {
      credentials: "include",
      cache: "no-store",
      signal,
    });
    const index: NoteIndex = {};
    for (const raw of payload.items ?? []) {
      const item = raw as Record<string, unknown>;
      const id = item.invoice_id ?? item.invoiceId;
      if (typeof id !== "string") continue;
      index[id] = {
        invoiceId: id,
        hasNote: Boolean(item.has_note ?? item.hasNote),
        tags: Array.isArray(item.tags)
          ? item.tags.filter((t): t is string => typeof t === "string")
          : [],
      };
    }
    return index;
  } catch (error) {
    // Unauthenticated or endpoint missing: behave as "no notes", not a crash.
    if (isNotFound(error)) return {};
    throw error;
  }
}
