/** Domain API client: payouts (#864). */

import { apiClient } from "./shared";
import { PayoutsResponseSchema, type PayoutRecord, type PayoutsResponse } from "./schemas";
import { validateApiResponse } from "./validation";
export type { PayoutRecord, PayoutsResponse };

export async function fetchInvestorPayouts(
  cursor?: string,
  signal?: AbortSignal,
): Promise<PayoutsResponse> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);

  const data = await apiClient.get<unknown>(`/investor/payouts?${params}`, { signal });
  return validateApiResponse(PayoutsResponseSchema, data, "/investor/payouts");
}

export async function fetchIssuerEarnings(
  cursor?: string,
  token?: string,
  signal?: AbortSignal,
): Promise<IssuerEarningsResponse> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);
  const payload = await apiClient.get<{
    summary?: unknown;
    invoices?: unknown[];
    has_more?: boolean;
    next_cursor?: string | null;
  }>(`/issuer/earnings?${params}`, { token, signal });
  return {
    summary: normalizeIssuerEarningsSummary(payload.summary ?? payload),
    invoices: (payload.invoices ?? []).map(normalizeIssuerInvoiceEarning),
    has_more: payload.has_more ?? false,
    next_cursor: payload.next_cursor ?? null,
  };
}

export interface IssuerInvoiceEarning {
  invoice_id: string;
  invoice_title: string;
  face_value: number;
  funded_date: string;
  gross_proceeds: number;
  platform_fee: number;
  net_payout: number;
  payout_status: IssuerPayoutStatus;
  transaction_hash?: string;
}

export async function withdrawIssuerEarnings(
  invoiceId: string,
  token?: string,
): Promise<{ success: boolean; transaction_hash?: string }> {
  return apiClient.post<{ success: boolean; transaction_hash?: string }>(
    `/issuer/earnings/${invoiceId}/withdraw`,
    undefined,
    { token },
  );
}

export interface IssuerEarningsResponse {
  summary: IssuerEarningsSummary;
  invoices: IssuerInvoiceEarning[];
  has_more: boolean;
  next_cursor: string | null;
}

export type IssuerPayoutStatus = "pending" | "paid" | "processing";

export interface IssuerEarningsSummary {
  gross_proceeds: number;
  platform_fee: number;
  net_payout: number;
}

function normalizeIssuerEarningsSummary(raw: any): IssuerEarningsSummary {
  return {
    gross_proceeds: Number(raw.gross_proceeds ?? raw.grossProceeds ?? 0),
    platform_fee: Number(raw.platform_fee ?? raw.platformFee ?? 0),
    net_payout: Number(raw.net_payout ?? raw.netPayout ?? 0),
  };
}

function normalizeIssuerInvoiceEarning(raw: any): IssuerInvoiceEarning {
  return {
    invoice_id: raw.invoice_id ?? raw.invoiceId ?? raw.id ?? "",
    invoice_title: raw.invoice_title ?? raw.invoiceTitle ?? raw.title ?? "",
    face_value: Number(raw.face_value ?? raw.faceValue ?? raw.amount ?? 0),
    funded_date: raw.funded_date ?? raw.fundedDate ?? raw.funded_at ?? "",
    gross_proceeds: Number(raw.gross_proceeds ?? raw.grossProceeds ?? 0),
    platform_fee: Number(raw.platform_fee ?? raw.platformFee ?? 0),
    net_payout: Number(raw.net_payout ?? raw.netPayout ?? 0),
    payout_status: raw.payout_status ?? raw.payoutStatus ?? "pending",
    transaction_hash: raw.transaction_hash ?? raw.transactionHash ?? undefined,
  };
}

// ---------------------------------------------------------------------------
// Operator approvals for delegated payout claims (#591)
// ---------------------------------------------------------------------------

export interface PayoutOperator {
  address: string;
  /** ISO timestamp after which the operator can no longer claim. */
  expires_at: string;
  approved_at?: string | null;
}

export async function fetchOperators(
  wallet: string,
  token?: string,
  signal?: AbortSignal,
): Promise<PayoutOperator[]> {
  const raw = await apiClient.get<unknown>(
    `/investors/${encodeURIComponent(wallet)}/operators`,
    { token, signal },
  );
  const rows: any[] = Array.isArray(raw) ? raw : ((raw as { operators?: any[] })?.operators ?? []);
  return rows.map((row) => ({
    address: String(row.address ?? row.operator),
    expires_at: String(row.expires_at),
    approved_at: row.approved_at ?? null,
  }));
}

export async function approveOperator(
  wallet: string,
  operator: string,
  expiresAt: string,
  token?: string,
): Promise<PayoutOperator> {
  const raw = await apiClient.post<Record<string, unknown>>(
    `/investors/${encodeURIComponent(wallet)}/operators`,
    { operator, expires_at: expiresAt },
    { token },
  );
  return {
    address: String(raw?.address ?? operator),
    expires_at: String(raw?.expires_at ?? expiresAt),
    approved_at: (raw?.approved_at as string | null | undefined) ?? new Date().toISOString(),
  };
}

export async function revokeOperator(
  wallet: string,
  operator: string,
  token?: string,
): Promise<void> {
  await apiClient.delete<void>(
    `/investors/${encodeURIComponent(wallet)}/operators/${encodeURIComponent(operator)}`,
    { token, parseAs: "void" },
  );
}
