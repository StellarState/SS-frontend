/** Server-side investor agreement acceptance records (#820). */

import { apiClient, ApiError } from "./shared";

export interface AcceptedAgreementRecord {
  version: string;
  acceptedAt: string;
  termsTitle: string;
  confirmationId: string;
  downloadUrl?: string;
}

export interface SubmitAgreementAcceptanceInput {
  version: string;
  acceptedAt: string;
  termsTitle: string;
}

function normalizeAcceptance(raw: unknown): AcceptedAgreementRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  const version = typeof record.version === "string" ? record.version : "";
  const confirmationId =
    typeof record.confirmationId === "string"
      ? record.confirmationId
      : typeof record.confirmation_id === "string"
        ? record.confirmation_id
        : "";
  if (!version || !confirmationId) return null;

  return {
    version,
    acceptedAt:
      typeof record.acceptedAt === "string"
        ? record.acceptedAt
        : typeof record.accepted_at === "string"
          ? record.accepted_at
          : new Date().toISOString(),
    termsTitle:
      typeof record.termsTitle === "string"
        ? record.termsTitle
        : typeof record.terms_title === "string"
          ? record.terms_title
          : "",
    confirmationId,
    downloadUrl:
      typeof record.downloadUrl === "string"
        ? record.downloadUrl
        : typeof record.download_url === "string"
          ? record.download_url
          : undefined,
  };
}

export async function fetchAcceptedAgreements(
  jwt?: string,
  signal?: AbortSignal,
): Promise<AcceptedAgreementRecord[]> {
  const payload = await apiClient.get<unknown>("/agreements/acceptances", {
    token: jwt,
    signal,
  });
  const rows = Array.isArray(payload)
    ? payload
    : Array.isArray((payload as { acceptances?: unknown[] })?.acceptances)
      ? (payload as { acceptances: unknown[] }).acceptances
      : [];
  return rows
    .map(normalizeAcceptance)
    .filter((row): row is AcceptedAgreementRecord => row !== null);
}

export async function submitAgreementAcceptance(
  input: SubmitAgreementAcceptanceInput,
  jwt?: string,
): Promise<AcceptedAgreementRecord> {
  const payload = await apiClient.post<unknown>(
    "/agreements/acceptances",
    {
      version: input.version,
      acceptedAt: input.acceptedAt,
      termsTitle: input.termsTitle,
    },
    { token: jwt },
  );
  const record = normalizeAcceptance(payload);
  if (!record) throw new ApiError(502, "Server did not return a confirmation id");
  return record;
}
