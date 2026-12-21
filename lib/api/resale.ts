/** Domain API client: resale (#864). */

import { apiClient, isNotFound } from "./shared";

/* ─── Secondary market listings (#463) ──────────────────────────────────── */

export const RESALE_INVOICE_TYPES: readonly string[] = [
  "trade_receivable",
  "supply_chain",
  "promissory_note",
  "equipment_lease",
  "service_contract",
];

export interface ResaleListing {
  id: string;
  invoice_id: string;
  invoice_title: string;
  invoice_type: string;
  quantity: number;
  remaining_quantity: number;
  /** Price per fraction, in XLM. */
  ask_price: number;
  /** Value of one fraction at maturity, in XLM. */
  maturity_value: number;
  maturity_date: string;
  /** Yield the invoice was issued at, shown beside the implied yield for comparison. */
  original_yield_percentage?: number | null;
  seller: string | null;
  status: "active" | "sold" | "cancelled";
  /** When the listing was created; present on newer responses. */
  listed_at?: string;
}

/* ─── Order book depth (#503) ─── */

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
  return apiClient.get<InvoiceOrderBook>(
    `/invoices/${encodeURIComponent(invoiceId)}/orderbook`,
    { signal },
  );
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
  try {
    const res = await apiClient.get<FundingDepthSnapshot | undefined>(
      `/invoices/${encodeURIComponent(invoiceId)}/funding-depth`,
      { signal },
    );
    if (!res || (typeof res === "object" && Object.keys(res).length === 0)) return null;
    return res;
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

export async function buyFraction(
  input: BuyFractionInput,
  token?: string,
): Promise<BuyFractionResult> {
  return apiClient.post<BuyFractionResult>(
    `/marketplace/listings/${input.listingId}/buy`,
    { quantity: input.quantity },
    { token },
  );
}

export interface BuyFractionInput {
  listingId: string;
  /** Number of fractions to purchase. */
  quantity: number;
}

export async function cancelLimitOrder(orderId: string): Promise<void> {
  await apiClient.post<void>(
    `/marketplace/limit-orders/${encodeURIComponent(orderId)}/cancel`,
    undefined,
    { parseAs: "void" },
  );
}

export async function fetchActiveLimitOrders(
  walletAddress: string,
  signal?: AbortSignal,
): Promise<LimitOrder[]> {
  const params = new URLSearchParams({
    address: walletAddress,
    status: "open",
  });
  const json = await apiClient.get<LimitOrder[] | { orders?: LimitOrder[] }>(
    `/marketplace/limit-orders?${params.toString()}`,
    { signal },
  );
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
  signal?: AbortSignal,
): Promise<LimitOrderHistoryResponse> {
  const params = new URLSearchParams({
    address: walletAddress,
    limit: String(limit),
  });
  if (cursor) params.set("cursor", cursor);
  const json = await apiClient.get<
    LimitOrder[] | { orders?: LimitOrder[]; has_more?: boolean; next_cursor?: string | null }
  >(`/marketplace/limit-orders/history?${params.toString()}`, { signal });
  return {
    orders: Array.isArray(json) ? json : (json.orders ?? []),
    has_more: Array.isArray(json) ? false : Boolean(json?.has_more ?? false),
    next_cursor: Array.isArray(json) ? null : (json?.next_cursor ?? null),
  };
}

export async function fetchLeaderboard(
  signal?: AbortSignal,
): Promise<LeaderboardInvestor[]> {
  const payload = await apiClient.get<unknown>("/leaderboard", { signal });
  const list = Array.isArray(payload)
    ? payload
    : ((payload as { investors?: unknown[] }).investors ?? []);
  return list.map(normalizeLeaderboardInvestor);
}

export async function fetchResaleListings(
  filters: ResaleListingFilters = {},
  signal?: AbortSignal,
): Promise<ResaleListingsResponse> {
  const params = buildResaleListingParams(filters);
  const query = params.toString();
  const payload = await apiClient.get<{
    listings?: any[];
    has_more?: boolean;
    next_cursor?: string | null;
  }>(`/marketplace/listings${query ? `?${query}` : ""}`, { signal });
  const rawList: any[] = Array.isArray(payload)
    ? payload
    : Array.isArray(payload?.listings)
      ? payload.listings
      : [];

  return {
    listings: rawList.map(normalizeResaleListing),
    has_more: Boolean(payload?.has_more ?? false),
    next_cursor: payload?.next_cursor ?? null,
  };
}

export interface LeaderboardInvestor {
  address: string;
  total_committed: number;
  invoice_count: number;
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
  return apiClient.post<PlaceLimitOrderResult>("/marketplace/limit-orders", {
    invoice_id: input.invoice_id,
    fraction_amount: input.fraction_amount,
    max_price_per_fraction: input.max_price_per_fraction,
  });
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
  return apiClient.post<{ success: boolean; transaction_hash: string }>(
    `/invoices/${encodeURIComponent(invoiceId)}/transfer-fractions`,
    {
      recipient,
      quantity,
      wallet: walletAddress,
    },
    { token },
  );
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

function normalizeLeaderboardInvestor(raw: any): LeaderboardInvestor {
  return {
    address:
      raw.address ??
      raw.wallet ??
      raw.wallet_address ??
      raw.walletAddress ??
      "",
    total_committed:
      raw.total_committed ?? raw.totalCommitted ?? raw.total ?? 0,
    invoice_count:
      raw.invoice_count ?? raw.invoiceCount ?? raw.invoices_count ?? 0,
  };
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

function normalizeResaleListing(raw: any): ResaleListing {
  const quantity = Number(
    raw.quantity ?? raw.shares ?? raw.shares_offered ?? 0,
  );
  const remaining = Number(
    raw.remaining_quantity ?? raw.remaining ?? raw.shares_remaining ?? quantity,
  );

  return {
    id: String(raw.id ?? raw.listing_id),
    invoice_id: String(raw.invoice_id ?? raw.invoiceId ?? ""),
    invoice_title: String(
      raw.invoice_title ?? raw.invoiceTitle ?? raw.title ?? "",
    ),
    invoice_type: String(raw.invoice_type ?? raw.invoiceType ?? "other"),
    seller: String(raw.seller ?? raw.seller_address ?? ""),
    quantity,
    remaining_quantity: remaining,
    ask_price: Number(raw.ask_price ?? raw.askPrice ?? raw.price ?? 0),
    maturity_value: Number(
      raw.maturity_value ?? raw.maturityValue ?? raw.face_value ?? 0,
    ),
    maturity_date: String(
      raw.maturity_date ?? raw.maturityDate ?? raw.due_date ?? "",
    ),
    listed_at: String(raw.listed_at ?? raw.listedAt ?? raw.created_at ?? ""),
    status: (raw.status ?? "active") as ResaleListingStatus,
  };
}

export type ResaleListingStatus = "active" | "sold" | "cancelled";
