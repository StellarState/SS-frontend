/**
 * Server-persisted tax profiles (#819). The backend is the source of truth
 * for the profile and its verification status — the browser never stores
 * tax identifiers and the user cannot change their own status.
 */

import { API_BASE, ApiError, asRecord, authHeaders, readApiJson, stringFrom } from "./shared";

export type ServerTaxProfileStatus = "pending" | "submitted" | "verified" | "rejected";

export interface ServerTaxProfile {
  country: string;
  maskedTin: string;
  formType: string;
  certified: boolean;
  status: ServerTaxProfileStatus;
  submittedAt: string;
  verifiedAt?: string;
}

const STATUSES: ServerTaxProfileStatus[] = ["pending", "submitted", "verified", "rejected"];

export function normalizeServerTaxProfile(raw: unknown): ServerTaxProfile | null {
  const record = asRecord(raw);
  const status = stringFrom(record.status).toLowerCase() as ServerTaxProfileStatus;
  if (!STATUSES.includes(status)) return null;
  return {
    country: stringFrom(record.country),
    maskedTin: stringFrom(record.maskedTin) || stringFrom(record.masked_tin),
    formType: stringFrom(record.formType) || stringFrom(record.form_type),
    certified: record.certified !== false,
    status,
    submittedAt: stringFrom(record.submittedAt) || stringFrom(record.submitted_at),
    verifiedAt:
      stringFrom(record.verifiedAt) || stringFrom(record.verified_at) || undefined,
  };
}

/** Returns null when no profile exists on the server yet (404). */
export async function fetchTaxProfile(token?: string): Promise<ServerTaxProfile | null> {
  const res = await fetch(`${API_BASE}/tax-profile`, {
    headers: authHeaders(token),
    cache: "no-store",
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new ApiError(res.status, "Failed to load tax profile");
  return normalizeServerTaxProfile(await readApiJson<unknown>(res));
}

export async function saveTaxProfileToServer(
  input: { country: string; tin: string; formType: string; certified: boolean },
  token?: string,
): Promise<ServerTaxProfile> {
  const res = await fetch(`${API_BASE}/tax-profile`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...authHeaders(token) },
    body: JSON.stringify({
      country: input.country,
      tin: input.tin,
      form_type: input.formType,
      certified: input.certified,
    }),
  });
  if (!res.ok) throw new ApiError(res.status, "Failed to save tax profile");
  const profile = normalizeServerTaxProfile(await readApiJson<unknown>(res));
  if (!profile) throw new Error("Server returned an incomplete tax profile");
  return profile;
}

export async function deleteTaxProfile(token?: string): Promise<void> {
  const res = await fetch(`${API_BASE}/tax-profile`, {
    method: "DELETE",
    headers: authHeaders(token),
  });
  if (!res.ok && res.status !== 404) {
    throw new ApiError(res.status, "Failed to delete tax profile");
  }
}
