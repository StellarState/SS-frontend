/** Domain API client: kyc (#864). */

import { apiClient } from "./shared";
import type { KycTier } from "@/lib/kycTier";
export type { KycTier };

export interface BusinessDetails {
  company_name: string;
  registration_number: string;
  country: string;
  address: string;
}

export interface DirectorDetails {
  name: string;
  id_document_url: string;
  date_of_birth: string;
}

export interface RegulatoryDocuments {
  certificate_of_incorporation_url: string;
  tax_id_url: string;
  bank_statement_url: string;
}

export interface KycSubmission {
  business_details: BusinessDetails;
  director_details: DirectorDetails;
  regulatory_documents: RegulatoryDocuments;
}

export interface BusinessKycStatus {
  status: "pending" | "approved" | "rejected" | "not_started";
  submitted_at: string | null;
  reviewed_at: string | null;
  rejection_reason: string | null;
}

/** Admin/user KYC state, as shown in the admin users table. Distinct from the
 * business-KYC `BusinessKycStatus` document status above. */
export type KycStatus =
  | "pending"
  | "approved"
  | "rejected"
  | "flagged"
  | "not_submitted";

/** Business/director KYC (KycOnboarding). Distinct from the seller
 * document-upload flow's `submitKyc`, which posts multipart FormData
 * instead of a JSON body. */
export async function submitBusinessKyc(
  data: KycSubmission,
): Promise<{ success: boolean }> {
  return apiClient.post<{ success: boolean }>("/kyc/submit", data);
}

export async function fetchKycStatus(
  signal?: AbortSignal,
): Promise<BusinessKycStatus> {
  return apiClient.get(`/kyc/status`, { signal });
}

/* ─── Issuer KYC documents (issue #469) ─────────────────────────────────── */

export const KYC_DOCUMENT_TYPES = [
  "business_registration",
  "director_id",
  "proof_of_address",
] as const;

export type KycDocumentType = (typeof KYC_DOCUMENT_TYPES)[number];

export type KycDocumentState = "pending" | "approved" | "rejected" | "expired";

export interface KycDocumentStatus {
  type: KycDocumentType;
  status: KycDocumentState;
  submitted_at: string | null;
  /** When an admin approved the document. */
  verified_at: string | null;
  /** When an approved document stops being valid. */
  expires_at: string | null;
  rejection_reason: string | null;
}

const KYC_DOCUMENT_STATES: KycDocumentState[] = [
  "pending",
  "approved",
  "rejected",
  "expired",
];

function normalizeKycDocument(raw: any): KycDocumentStatus | null {
  const type = raw?.type ?? raw?.document_type ?? raw?.documentType;
  if (!(KYC_DOCUMENT_TYPES as readonly string[]).includes(type)) return null;
  const rawStatus = String(raw.status ?? "").toLowerCase();
  return {
    type,
    status: KYC_DOCUMENT_STATES.includes(rawStatus as KycDocumentState)
      ? (rawStatus as KycDocumentState)
      : "pending",
    submitted_at: raw.submitted_at ?? raw.submittedAt ?? null,
    verified_at: raw.verified_at ?? raw.verifiedAt ?? raw.reviewed_at ?? null,
    expires_at: raw.expires_at ?? raw.expiresAt ?? raw.expiry_date ?? null,
    rejection_reason:
      raw.rejection_reason ?? raw.rejectionReason ?? raw.reason ?? null,
  };
}

/** Verification state of each issuer KYC document. Unknown types are dropped. */
export async function fetchKycDocuments(
  token?: string,
  signal?: AbortSignal,
): Promise<KycDocumentStatus[]> {
  const payload = await apiClient.get<unknown>("/kyc/documents", { token, signal });
  const docs = Array.isArray(payload)
    ? payload
    : ((payload as { documents?: unknown[] }).documents ?? []);
  return docs
    .map(normalizeKycDocument)
    .filter(
      (d: KycDocumentStatus | null): d is KycDocumentStatus => d !== null,
    );
}

/**
 * Replaces a rejected or expired document with a newly uploaded one. The
 * backend resets the document to `pending`; that is assumed if it omits it.
 */
export async function resubmitKycDocument(
  type: KycDocumentType,
  documentUrl: string,
  token?: string,
): Promise<KycDocumentStatus> {
  const payload = await apiClient.post<Record<string, unknown> | null>(
    `/kyc/documents/${encodeURIComponent(type)}/resubmit`,
    { document_url: documentUrl },
    { token },
  );
  return (
    normalizeKycDocument({
      type,
      ...payload,
      status: payload?.status ?? "pending",
    }) ?? {
      type,
      status: "pending",
      submitted_at: new Date().toISOString(),
      verified_at: null,
      expires_at: null,
      rejection_reason: null,
    }
  );
}

export async function submitKyc(data: FormData): Promise<{ success: boolean }> {
  return apiClient.post<{ success: boolean }>("/kyc/submit", data);
}

export type SellerKycStatusValue =
  | "pending"
  | "rejected"
  | "approved"
  | "requires_resubmission"
  | "not_submitted";

export interface SellerKycSubmission {
  fullName: string;
  country: string;
  idType: string;
}

export interface SellerKycStatus {
  status: SellerKycStatusValue;
  rejection_reason?: string | null;
  rejectionReason?: string | null;
  reason?: string | null;
  previousSubmission?: SellerKycSubmission | null;
}

function normalizeSellerKycStatus(raw: any): SellerKycStatus {
  const submission = raw.previous_submission ?? raw.previousSubmission ?? null;
  return {
    status: raw.status ?? raw.kyc_status ?? raw.kycStatus ?? "not_submitted",
    rejection_reason:
      raw.rejection_reason ?? raw.rejectionReason ?? raw.reason ?? null,
    previousSubmission: submission
      ? {
          fullName: submission.full_name ?? submission.fullName ?? "",
          country: submission.country ?? "",
          idType: submission.id_type ?? submission.idType ?? "",
        }
      : null,
  };
}

export async function fetchSellerKycStatus(
  token?: string,
  signal?: AbortSignal,
): Promise<SellerKycStatus> {
  const payload = await apiClient.get<unknown>("/kyc/status", { token, signal });
  return normalizeSellerKycStatus(payload);
}

/**
 * On-chain KYC tier status (#475).
 *
 * The `kyc_tier` contract records the tier for each investor address and the
 * registrar keeps the running commitment totals used here; the backend exposes
 * a read-only view of it. The wallet address is therefore an explicit input —
 * the tier is a property of the address, not of this browser session.
 */
export interface KycTierStatus {
  address: string;
  tier: KycTier;
  /** Total committed across all invoices, in XLM. */
  cumulative_invested: number;
  /** Largest single-invoice commitment held, in XLM. */
  largest_commitment: number;
  /** Per-invoice cap at this tier; `null` when uncapped. */
  per_invoice_limit?: number | null;
  /** Cumulative cap at this tier; `null` when uncapped. */
  cumulative_limit?: number | null;
  updated_at: string;
}

export async function fetchKycTierStatus(
  address: string,
  token?: string,
  signal?: AbortSignal,
): Promise<KycTierStatus> {
  const params = new URLSearchParams({ address });
  return apiClient.get<KycTierStatus>(`/kyc/tier?${params.toString()}`, {
    token,
    signal,
  });
}

/* ─── Restored exports lost in the 88e43dc merge ─────────────────────────── */

export interface AccreditationStatus {
  wallet: string;
  tier: AccreditationTier;
  /** Minimum face value (XLM) that requires accreditation. */
  high_value_threshold: number;
  /** When the current accreditation lapses; absent before the backend reports it (#543). */
  expires_at?: string | null;
}

export type AccreditationTier = "unaccredited" | "accredited" | "qualified";

export async function fetchAccreditationStatus(
  walletAddress: string,
  token?: string,
  signal?: AbortSignal,
): Promise<AccreditationStatus> {
  const payload = await apiClient.get<unknown>(
    `/investors/${encodeURIComponent(walletAddress)}/accreditation`,
    { token, signal },
  );
  return normalizeAccreditationStatus(payload, walletAddress);
}

export async function fetchKycHistory(
  wallet: string,
  cursor?: string,
  token?: string,
  signal?: AbortSignal,
): Promise<KycHistoryResponse> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);

  return apiClient.get<KycHistoryResponse>(
    `/admin/users/${wallet}/kyc/history?${params}`,
    { token, signal },
  );
}

export async function updateUserKycStatus(
  wallet: string,
  status: KycStatus,
  reason?: string,
  token?: string,
): Promise<{ success: boolean }> {
  return apiClient.patch<{ success: boolean }>(
    `/admin/users/${wallet}/kyc`,
    { status, reason },
    { token },
  );
}

export interface KycHistoryResponse {
  history: KycHistoryEntry[];
  has_more: boolean;
  next_cursor: string | null;
}

export interface KycHistoryEntry {
  id: string;
  wallet: string;
  status: KycStatus;
  submitted_at: string;
  reviewed_at?: string;
  reviewed_by?: string;
  rejection_reason?: string;
  documents: string[];
}

function normalizeAccreditationStatus(
  raw: any,
  wallet: string,
): AccreditationStatus {
  return {
    wallet: raw.wallet ?? raw.address ?? wallet,
    tier: normalizeAccreditationTier(
      raw.tier ?? raw.accreditation_tier ?? raw.accreditationTier,
    ),
    high_value_threshold: Number(
      raw.high_value_threshold ??
        raw.highValueThreshold ??
        raw.threshold ??
        100_000,
    ),
    expires_at: raw.expires_at ?? raw.expiresAt ?? null,
  };
}

function normalizeKycStatus(raw: any): KycStatus {
  const v = String(raw ?? "")
    .toLowerCase()
    .replace(/[-\s]/g, "_");
  if ((KYC_STATUSES as string[]).includes(v)) return v as KycStatus;
  if (v === "notsubmitted" || v === "none" || v === "missing")
    return "not_submitted";
  if (v === "in_review" || v === "inreview" || v === "under_review")
    return "flagged";
  return "not_submitted";
}

function normalizeAccreditationTier(raw: any): AccreditationTier {
  const v = String(raw ?? "").toLowerCase();
  if ((ACCREDITATION_TIERS as string[]).includes(v))
    return v as AccreditationTier;
  if (v === "none" || v === "basic") return "unaccredited";
  if (v === "standard" || v === "verified") return "accredited";
  if (v === "institutional" || v === "sophisticated") return "qualified";
  return "unaccredited";
}

const KYC_STATUSES: KycStatus[] = [
  "pending",
  "approved",
  "rejected",
  "flagged",
  "not_submitted",
];

const ACCREDITATION_TIERS: AccreditationTier[] = [
  "unaccredited",
  "accredited",
  "qualified",
];
