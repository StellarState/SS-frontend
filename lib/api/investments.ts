import { API_BASE } from "./shared";
import { idempotencyHeaders } from "@/lib/idempotency";
import { parseInvestError } from "@/lib/investCurrency";
import type { InvestmentPosition } from "@/lib/portfolio";
import type { InvestInInvoiceResult } from "./protocol";

export type ActivityEventType =
  | "investment"
  | "secondary_buy"
  | "secondary_sell"
  | "transfer"
  | "settlement"
  | "kyc_submitted"
  | "kyc_approved"
  | "kyc_rejected";

export interface ActivityEvent {
  id: string;
  type: ActivityEventType;
  description: string;
  amount: number | null;
  currency: string;
  timestamp: string;
  related_id: string | null;
  metadata: Record<string, unknown>;
}

export interface ActivityResponse {
  events: ActivityEvent[];
  has_more: boolean;
  next_cursor: string | null;
}

export interface PortfolioSummary {
  total_invested: number;
  total_yield_earned: number;
  active_holdings_count: number;
}

export interface UpcomingMaturity {
  invoice_id: string;
  title: string;
  amount: number;
  due_date: string;
  days_remaining: number;
}

export async function investInInvoice(
  invoiceId: string,
  amount: number,
  currency?: string,
  trancheType?: 1 | 2,
  options?: { idempotencyKey?: string },
): Promise<InvestInInvoiceResult> {
  const res = await fetch(`${API_BASE}/invoices/${invoiceId}/invest`, {
    method: "POST",
    // One key per invest intent, reused on retry (#880, docs/IDEMPOTENCY.md).
    headers: {
      "Content-Type": "application/json",
      ...idempotencyHeaders(options?.idempotencyKey),
    },
    body: JSON.stringify({
      amount,
      ...(currency ? { currency } : {}),
      ...(trancheType ? { tranche_type: trancheType } : {}),
    }),
  });
  if (!res.ok) {
    if (currency) {
      throw parseInvestError(await res.json().catch(() => null));
    }
    throw new Error("Investment failed");
  }
  return res.json();
}

export async function fetchActivity(
  cursor?: string,
  type?: ActivityEventType,
  startDate?: string,
  endDate?: string,
): Promise<ActivityResponse> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);
  if (type) params.set("type", type);
  if (startDate) params.set("start_date", startDate);
  if (endDate) params.set("end_date", endDate);
  const res = await fetch(`${API_BASE}/activity?${params}`);
  if (!res.ok) throw new Error("Failed to fetch activity");
  return res.json();
}

export async function fetchPortfolioSummary(): Promise<PortfolioSummary> {
  const res = await fetch(`${API_BASE}/portfolio/summary`);
  if (!res.ok) throw new Error("Failed to fetch portfolio summary");
  return res.json();
}

export async function fetchRecentActivity(limit = 5): Promise<ActivityEvent[]> {
  const res = await fetch(
    `${API_BASE}/portfolio/recent-activity?limit=${limit}`,
  );
  if (!res.ok) throw new Error("Failed to fetch recent activity");
  return res.json();
}

export interface PortfolioResponse {
  positions: InvestmentPosition[];
}

export async function fetchPortfolio(): Promise<PortfolioResponse> {
  const res = await fetch(`${API_BASE}/investor/portfolio`);
  if (!res.ok) throw new Error("Failed to fetch portfolio");
  return res.json();
}

export interface PayoutRecord {
  invoiceId: string;
  sellerName: string;
  amountInvested: number;
  amountReceived: number;
  yield: number;
  settledAt: string;
  /** Soroban transaction hash, when the backend provides one. */
  transaction_hash?: string;
  transactionHash?: string;
}

export interface PayoutsResponse {
  payouts: PayoutRecord[];
  has_more: boolean;
  next_cursor: string | null;
}

export async function fetchInvestorPayouts(
  cursor?: string,
): Promise<PayoutsResponse> {
  const params = new URLSearchParams();
  if (cursor) params.set("cursor", cursor);

  const res = await fetch(`${API_BASE}/investor/payouts?${params}`);
  if (!res.ok) throw new Error("Failed to fetch payout history");
  return res.json();
}

export const LOYALTY_TIERS = ["bronze", "silver", "gold", "platinum"] as const;

export interface ReserveObligationRecord {
  id: string;
  invoiceId: string;
  invoiceTitle: string;
  dueDate: string;
  amount: number;
  currency: string;
  status: "pending" | "settled" | "overdue";
}
