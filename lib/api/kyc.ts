import { API_BASE, authHeaders } from "./shared";
import type { KycTier } from "@/lib/kycTier";
import { asRecord, enumField, firstDefined, nullableStringField, numberField, recordField, stringField, stringFrom } from "@/lib/unknown";
import { readErrorMessage } from "./errors";
import { normalizeAccreditationTier } from "./types";
import type { AccreditationTier } from "./types";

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
  const res = await fetch(`${API_BASE}/kyc/submit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw new Error("Failed to submit KYC");
  return res.json();
}

export async function fetchKycStatus(): Promise<BusinessKycStatus> {
  const res = await fetch(`${API_BASE}/kyc/status`);
  if (!res.ok) throw new Error("Failed to fetch KYC status");
  return res.json();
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

function normalizeKycDocument(input: unknown): KycDocumentStatus | null {
  const raw = asRecord(input);
  const type = firstDefined(raw, ["type", "document_type", "documentType"]);
  const knownType = KYC_DOCUMENT_TYPES.find((option) => option === type);
  if (!knownType) return null;
  const rawStatus = stringField(raw, ["status"]).toLowerCase();
  return {
    type: knownType,
    status:
      KYC_DOCUMENT_STATES.find((option) => option === rawStatus) ?? "pending",
    submitted_at: nullableStringField(raw, ["submitted_at", "submittedAt"]),
    verified_at: nullableStringField(raw, [
      "verified_at",
      "verifiedAt",
      "reviewed_at",
    ]),
    expires_at: nullableStringField(raw, [
      "expires_at",
      "expiresAt",
      "expiry_date",
    ]),
    rejection_reason: nullableStringField(raw, [
      "rejection_reason",
      "rejectionReason",
      "reason",
    ]),
  };
}

/** Verification state of each issuer KYC document. Unknown types are dropped. */
export async function fetchKycDocuments(
  token?: string,
): Promise<KycDocumentStatus[]> {
  const res = await fetch(`${API_BASE}/kyc/documents`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch KYC documents");
  const payload = await res.json();
  const docs = Array.isArray(payload) ? payload : (payload.documents ?? []);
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
  const res = await fetch(
    `${API_BASE}/kyc/documents/${encodeURIComponent(type)}/resubmit`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
      body: JSON.stringify({ document_url: documentUrl }),
    },
  );
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, "Failed to resubmit document"));
  }
  const payload = await res.json().catch(() => null);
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

export async function uploadDocument(file: File): Promise<{ url: string }> {
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch(`${API_BASE}/upload`, {
    method: "POST",
    body: formData,
  });
  if (!res.ok) throw new Error("Failed to upload document");
  return res.json();
}

export async function submitKyc(data: FormData): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/kyc/submit`, {
    method: "POST",
    body: data,
  });
  if (!res.ok) throw new Error("KYC submission failed");
  return res.json();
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

const SELLER_KYC_STATUS_VALUES: SellerKycStatusValue[] = [
  "pending",
  "rejected",
  "approved",
  "requires_resubmission",
  "not_submitted",
];

function normalizeSellerKycStatus(input: unknown): SellerKycStatus {
  const raw = asRecord(input);
  const submission = recordField(raw, [
    "previous_submission",
    "previousSubmission",
  ]);
  return {
    status: enumField(
      raw,
      ["status", "kyc_status", "kycStatus"],
      SELLER_KYC_STATUS_VALUES,
      "not_submitted",
    ),
    rejection_reason: nullableStringField(raw, [
      "rejection_reason",
      "rejectionReason",
      "reason",
    ]),
    previousSubmission: submission
      ? {
          fullName: stringField(submission, ["full_name", "fullName"]),
          country: stringField(submission, ["country"]),
          idType: stringField(submission, ["id_type", "idType"]),
        }
      : null,
  };
}

export async function fetchSellerKycStatus(
  token?: string,
): Promise<SellerKycStatus> {
  const res = await fetch(`${API_BASE}/kyc/status`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch KYC status");
  return normalizeSellerKycStatus(await res.json());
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
): Promise<KycTierStatus> {
  const params = new URLSearchParams({ address });
  const res = await fetch(`${API_BASE}/kyc/tier?${params.toString()}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch KYC tier status");
  return res.json();
}

export interface AccreditationStatus {
  wallet: string;
  tier: AccreditationTier;
  /** Minimum face value (XLM) that requires accreditation. */
  high_value_threshold: number;
  /** When the current accreditation lapses; absent before the backend reports it (#543). */
  expires_at?: string | null;
}

export async function fetchAccreditationStatus(
  walletAddress: string,
  token?: string,
): Promise<AccreditationStatus> {
  const res = await fetch(
    `${API_BASE}/investors/${encodeURIComponent(walletAddress)}/accreditation`,
    { headers: authHeaders(token) },
  );
  if (!res.ok) throw new Error("Failed to fetch accreditation status");
  return normalizeAccreditationStatus(await res.json(), walletAddress);
}

export async function fetchKycHistory(
  wallet: string,
  cursor?: string,
  token?: string,
): Promise<KycHistoryResponse> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);

  const res = await fetch(
    `${API_BASE}/admin/users/${wallet}/kyc/history?${params}`,
    {
      headers: authHeaders(token),
    },
  );
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, "Failed to fetch KYC history"));
  }
  return res.json();
}

export function isAccreditedForInvoice(
  tier: AccreditationTier,
  faceValue: number,
  threshold: number,
): boolean {
  if (faceValue < threshold) return true;
  return tier === "accredited" || tier === "qualified";
}

export async function updateUserKycStatus(
  wallet: string,
  status: KycStatus,
  reason?: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/admin/users/${wallet}/kyc`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...authHeaders(token) },
    body: JSON.stringify({ status, reason }),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, "Failed to update KYC status"));
  }
  return res.json();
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

/* ─── Restored internal helpers ─── */

function normalizeAccreditationStatus(
  input: unknown,
  wallet: string,
): AccreditationStatus {
  const raw = asRecord(input);
  return {
    wallet: stringField(raw, ["wallet", "address"], wallet),
    tier: normalizeAccreditationTier(
      firstDefined(raw, ["tier", "accreditation_tier", "accreditationTier"]),
    ),
    high_value_threshold: numberField(
      raw,
      ["high_value_threshold", "highValueThreshold", "threshold"],
      100_000,
    ),
    expires_at: nullableStringField(raw, ["expires_at", "expiresAt"]),
  };
}

export function normalizeKycStatus(input: unknown): KycStatus {
  const v = stringFrom(input)
    .toLowerCase()
    .replace(/[-\s]/g, "_");
  const known = KYC_STATUSES.find((option) => option === v);
  if (known) return known;
  if (v === "notsubmitted" || v === "none" || v === "missing")
    return "not_submitted";
  if (v === "in_review" || v === "inreview" || v === "under_review")
    return "flagged";
  return "not_submitted";
}

const KYC_STATUSES: KycStatus[] = [
  "pending",
  "approved",
  "rejected",
  "flagged",
  "not_submitted",
];
