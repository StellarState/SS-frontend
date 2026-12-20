/**
 * Server-persisted tax profiles (#819). The backend is the source of truth
 * for the profile and its verification status — the browser never stores
 * tax identifiers and the user cannot change their own status.
 */

import { apiClient, ApiError, asRecord, isNotFound, stringFrom } from "./shared";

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
export async function fetchTaxProfile(
  token?: string,
  signal?: AbortSignal,
): Promise<ServerTaxProfile | null> {
  try {
    const payload = await apiClient.get<unknown>("/tax-profile", {
      token,
      cache: "no-store",
      signal,
    });
    return normalizeServerTaxProfile(payload);
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

export async function saveTaxProfileToServer(
  input: { country: string; tin: string; formType: string; certified: boolean },
  token?: string,
): Promise<ServerTaxProfile> {
  const payload = await apiClient.put<unknown>(
    "/tax-profile",
    {
      country: input.country,
      tin: input.tin,
      form_type: input.formType,
      certified: input.certified,
    },
    { token },
  );
  const profile = normalizeServerTaxProfile(payload);
  if (!profile) throw new ApiError(502, "Server returned an incomplete tax profile");
  return profile;
}

export async function deleteTaxProfile(token?: string): Promise<void> {
  try {
    await apiClient.delete<void>("/tax-profile", { token, parseAs: "void" });
  } catch (error) {
    if (isNotFound(error)) return;
    throw error;
  }
}
