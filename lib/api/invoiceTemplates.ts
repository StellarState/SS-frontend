/** Invoice template storage with a localStorage fallback (#609). */

import { apiClient, isCancelledError } from "./shared";
import { getBrowserStorage, type StorageLike } from "@/lib/storage";
import {
  readTemplates,
  TEMPLATE_STORAGE_KEY,
  writeTemplates,
  type InvoiceTemplate,
} from "@/lib/invoiceTemplates";

function browserStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  return getBrowserStorage();
}

function localTemplates(storage: StorageLike | null): InvoiceTemplate[] {
  return storage ? readTemplates(storage) : [];
}

function hasLocalState(storage: StorageLike | null): boolean {
  if (!storage) return false;
  try {
    return storage.getItem(TEMPLATE_STORAGE_KEY) !== null;
  } catch {
    return false;
  }
}

/**
 * Once the user has saved or deleted a template, localStorage is authoritative.
 * That keeps a stale backend response from resurrecting a deleted template or
 * hiding a new one before the mirror has caught up.
 */
export async function listInvoiceTemplates(
  signal?: AbortSignal,
): Promise<InvoiceTemplate[]> {
  const storage = browserStorage();
  if (hasLocalState(storage)) return localTemplates(storage);

  try {
    const payload = await apiClient.get<unknown>("/invoice-templates", { signal });
    const rows = Array.isArray(payload)
      ? payload
      : typeof payload === "object" && payload !== null && Array.isArray((payload as { templates?: unknown }).templates)
        ? (payload as { templates: unknown[] }).templates
        : [];
    const templates = rows.filter((entry): entry is InvoiceTemplate => {
      const record = typeof entry === "object" && entry !== null
        ? (entry as Record<string, unknown>)
        : {};
      return typeof record.id === "string" && typeof record.name === "string";
    });
    if (templates.length > 0) {
      if (storage) writeTemplates(storage, templates);
      return templates;
    }
  } catch (error) {
    if (isCancelledError(error)) throw error;
    // Fall through to local storage.
  }

  return localTemplates(storage);
}

export async function saveInvoiceTemplate(template: InvoiceTemplate): Promise<InvoiceTemplate[]> {
  const storage = browserStorage();
  const current = localTemplates(storage);
  const next = [template, ...current.filter((entry) => entry.id !== template.id)];
  if (storage) writeTemplates(storage, next);

  try {
    await apiClient.post("/invoice-templates", template);
  } catch {
    // Local persistence is sufficient for this feature.
  }
  return next;
}

export async function deleteInvoiceTemplate(id: string): Promise<InvoiceTemplate[]> {
  const storage = browserStorage();
  const current = localTemplates(storage);
  const next = current.filter((entry) => entry.id !== id);
  if (storage) writeTemplates(storage, next);

  try {
    await apiClient.delete(`/invoice-templates/${encodeURIComponent(id)}`, {
      parseAs: "void",
    });
  } catch {
    // Local persistence is sufficient for this feature.
  }
  return next;
}
