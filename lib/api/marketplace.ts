import { API_BASE, authHeaders } from "./shared";
import { arrayField, asRecord, enumField, numberField, stringField } from "@/lib/unknown";
import { readConflictErrorMessage, readErrorMessage } from "./errors";
import type { BuyFractionInput } from "./invoices";
import type { ResaleListing } from "./wallet";

export interface OrderBookLevel {
  /** Price per fraction, in XLM. */
  price: number;
  /** Fractions open at this price (not cumulative). */
  quantity: number;
}

export interface InvoiceOrderBook {
  /** Open buy orders. */
  bids: OrderBookLevel[];
  /** Open listings. */
  asks: OrderBookLevel[];
  /** Mid-price from the API; derived from best bid and ask when absent. */
  mid_price?: number | null;
}

export async function fetchInvoiceOrderBook(
  invoiceId: string,
  signal?: AbortSignal,
): Promise<InvoiceOrderBook> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/orderbook`,
    {
      signal,
    },
  );
  if (!res.ok) throw new Error("Failed to fetch order book");
  return res.json();
}

export interface FundingDepthSnapshot {
  levels: Array<{ committed: number; estimatedHours: number | null }>;
  updatedAt: string;
  live: boolean;
}

export async function fetchInvoiceFundingDepth(
  invoiceId: string,
  signal?: AbortSignal,
): Promise<FundingDepthSnapshot | null> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/funding-depth`,
    { signal },
  );
  if (res.status === 404 || res.status === 204) return null;
  if (!res.ok) throw new Error("Failed to fetch funding depth");
  return res.json();
}

export async function buyFraction(
  input: BuyFractionInput,
  token?: string,
): Promise<BuyFractionResult> {
  const res = await fetch(
    `${API_BASE}/marketplace/listings/${input.listingId}/buy`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
      body: JSON.stringify({ quantity: input.quantity }),
    },
  );
  if (!res.ok) {
    const message = await readConflictErrorMessage(
      res,
      "Failed to buy fraction",
    );
    throw new Error(message);
  }
  return res.json();
}

export async function cancelLimitOrder(orderId: string): Promise<void> {
  const res = await fetch(
    `${API_BASE}/marketplace/limit-orders/${encodeURIComponent(orderId)}/cancel`,
    { method: "POST" },
  );
  if (!res.ok) {
    const msg = await readErrorMessage(res, "Failed to cancel limit order");
    throw new Error(msg);
  }
}

export async function fetchActiveLimitOrders(
  walletAddress: string,
): Promise<LimitOrder[]> {
  const url = new URL(
    `${API_BASE}/marketplace/limit-orders`,
    typeof window !== "undefined" ? window.location.href : "http://localhost",
  );
  url.searchParams.set("address", walletAddress);
  url.searchParams.set("status", "open");
  const res = await fetch(url.toString());
  if (!res.ok) throw new Error("Failed to fetch limit orders");
  const json = await res.json();
  return Array.isArray(json) ? json : (json.orders ?? []);
}

export interface LimitOrderHistoryResponse {
  orders: LimitOrder[];
  has_more: boolean;
  next_cursor: string | null;
}

export async function fetchLimitOrderHistory(
  walletAddress: string,
  cursor?: string,
  limit = 10,
): Promise<LimitOrderHistoryResponse> {
  const params = new URLSearchParams({
    address: walletAddress,
    limit: String(limit),
  });
  if (cursor) params.set("cursor", cursor);
  const res = await fetch(
    `${API_BASE}/marketplace/limit-orders/history?${params.toString()}`,
  );
  if (!res.ok) throw new Error("Failed to fetch limit order history");
  const json = await res.json();
  return {
    orders: Array.isArray(json) ? json : (json.orders ?? []),
    has_more: Array.isArray(json) ? false : Boolean(json?.has_more ?? false),
    next_cursor: Array.isArray(json) ? null : (json?.next_cursor ?? null),
  };
}

export async function fetchResaleListings(
  filters: ResaleListingFilters = {},
  signal?: AbortSignal,
): Promise<ResaleListingsResponse> {
  const params = buildResaleListingParams(filters);
  const query = params.toString();
  const res = await fetch(
    `${API_BASE}/marketplace/listings${query ? `?${query}` : ""}`,
    { signal },
  );
  if (!res.ok) throw new Error("Failed to fetch resale listings");

  const payload = await res.json();
  const rawList: unknown[] = Array.isArray(payload)
    ? payload
    : arrayField(asRecord(payload), ["listings"]);

  return {
    listings: rawList.map(normalizeResaleListing),
    has_more: Boolean(payload?.has_more ?? false),
    next_cursor: payload?.next_cursor ?? null,
  };
}

export interface LimitOrder {
  id: string;
  invoice_id: string;
  investor_address: string;
  fraction_amount: number;
  max_price_per_fraction: number;
  total_escrowed: number;
  status: "open" | "filled" | "cancelled" | "expired";
  created_at: string;
}

export async function placeLimitOrder(
  input: PlaceLimitOrderInput,
): Promise<PlaceLimitOrderResult> {
  const res = await fetch(`${API_BASE}/marketplace/limit-orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      invoice_id: input.invoice_id,
      fraction_amount: input.fraction_amount,
      max_price_per_fraction: input.max_price_per_fraction,
    }),
  });
  if (!res.ok) {
    const msg = await readErrorMessage(res, "Failed to place limit order");
    throw new Error(msg);
  }
  return res.json();
}

export interface PlaceLimitOrderInput {
  invoice_id: string;
  fraction_amount: number;
  max_price_per_fraction: number;
}

export interface ResaleListingFilters {
  invoiceId?: string;
  invoiceType?: string;
  minYield?: number;
  maxYield?: number;
  minPrice?: number;
  maxPrice?: number;
  /** Only listings maturing within this many days. */
  maxDaysToMaturity?: number;
}

export async function transferInvoiceFractions(
  invoiceId: string,
  recipient: string,
  quantity: number,
  walletAddress: string,
  token?: string,
): Promise<{ success: boolean; transaction_hash: string }> {
  const res = await fetch(
    `${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/transfer-fractions`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...authHeaders(token),
      },
      body: JSON.stringify({
        recipient,
        quantity,
        wallet: walletAddress,
      }),
    },
  );
  if (!res.ok) throw new Error("Failed to transfer invoice fractions");
  return res.json();
}

export async function transferInvoicePosition(
  invoiceId: string,
  buyer: string,
  salePriceXlm: number,
  walletAddress: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(
    `${API_BASE}/invoices/${invoiceId}/transfer-position`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...authHeaders(token),
      },
      body: JSON.stringify({
        buyer,
        sale_price: salePriceXlm,
        wallet: walletAddress,
      }),
    },
  );
  if (!res.ok) throw new Error("Failed to transfer position");
  return res.json();
}

export interface BuyFractionResult {
  success: boolean;
  transaction_hash?: string;
  /** Remaining quantity reported by the contract after the transfer. */
  remaining_quantity?: number;
}

export interface ResaleListingsResponse {
  listings: ResaleListing[];
  has_more: boolean;
  next_cursor: string | null;
}

export interface PlaceLimitOrderResult {
  success: boolean;
  order: LimitOrder;
  transaction_hash?: string;
}

function buildResaleListingParams(
  filters: ResaleListingFilters = {},
): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.invoiceType && filters.invoiceType !== "all") {
    params.set("invoice_type", filters.invoiceType);
  }
  if (filters.minYield !== undefined && filters.minYield > 0) {
    params.set("min_yield", String(filters.minYield));
  }
  if (filters.maxYield !== undefined && filters.maxYield > 0) {
    params.set("max_yield", String(filters.maxYield));
  }
  if (filters.minPrice !== undefined && filters.minPrice > 0) {
    params.set("min_price", String(filters.minPrice));
  }
  if (filters.maxPrice !== undefined && filters.maxPrice > 0) {
    params.set("max_price", String(filters.maxPrice));
  }
  if (
    filters.maxDaysToMaturity !== undefined &&
    filters.maxDaysToMaturity > 0
  ) {
    params.set("max_days_to_maturity", String(filters.maxDaysToMaturity));
  }
  return params;
}

const RESALE_LISTING_STATUSES: ResaleListingStatus[] = [
  "active",
  "sold",
  "cancelled",
];

function normalizeResaleListing(input: unknown): ResaleListing {
  const raw = asRecord(input);
  const quantity = numberField(raw, ["quantity", "shares", "shares_offered"]);
  const remaining = numberField(
    raw,
    ["remaining_quantity", "remaining", "shares_remaining"],
    quantity,
  );

  return {
    id: stringField(raw, ["id", "listing_id"]),
    invoice_id: stringField(raw, ["invoice_id", "invoiceId"]),
    invoice_title: stringField(raw, ["invoice_title", "invoiceTitle", "title"]),
    invoice_type: stringField(raw, ["invoice_type", "invoiceType"], "other"),
    seller: stringField(raw, ["seller", "seller_address"]),
    quantity,
    remaining_quantity: remaining,
    ask_price: numberField(raw, ["ask_price", "askPrice", "price"]),
    maturity_value: numberField(raw, [
      "maturity_value",
      "maturityValue",
      "face_value",
    ]),
    maturity_date: stringField(raw, [
      "maturity_date",
      "maturityDate",
      "due_date",
    ]),
    listed_at: stringField(raw, ["listed_at", "listedAt", "created_at"]),
    status: enumField(raw, ["status"], RESALE_LISTING_STATUSES, "active"),
  };
}

export type ResaleListingStatus = "active" | "sold" | "cancelled";
