/**
 * Zod schemas for core API responses (#863).
 *
 * TypeScript types for invoice, investment, and payout responses are inferred
 * directly from these schemas so compile-time types and runtime validation
 * stay in sync.
 */

import { z } from "zod";
import { ISSUER_TIERS } from "@/lib/issuers";

export const SectorBenchmarkSchema = z.object({
  sector_avg_yield: z.number().nullable(),
  sample_size: z.number(),
});

export type SectorBenchmark = z.infer<typeof SectorBenchmarkSchema>;

export const InvoiceStatusSchema = z.enum([
  "draft",
  "pending",
  "open",
  "funded",
  "settled",
  "rejected",
  "defaulted",
  "cancelled",
]);

export const InvoiceRiskTierSchema = z.enum(["A", "B", "C", "D"]);

export const InvoiceSchema = z.object({
  id: z.string(),
  title: z.string(),
  seller: z.string(),
  amount: z.number(),
  raised: z.number(),
  investor_count: z.number(),
  status: InvoiceStatusSchema,
  due_date: z.string(),
  yield_percentage: z.number().optional(),
  fraction_price: z.number().optional(),
  min_investment: z.number().optional(),
  min_funding_threshold: z.number().nullable().optional(),
  max_funding_cap: z.number().nullable().optional(),
  rejection_reason: z.string().optional(),
  risk_rating: z
    .object({
      tier: InvoiceRiskTierSchema,
      score: z.number().optional(),
    })
    .optional(),
  category: z.string().optional(),
  risk_tier: z.string().optional(),
  region: z.string().optional(),
  tags: z.array(z.string()).optional(),
  funded_at: z.string().nullable().optional(),
  settled_at: z.string().nullable().optional(),
  raised_last_24h: z.number().optional(),
  invoice_number: z.string().optional(),
  created_at: z.string().optional(),
  has_more: z.boolean().optional().default(false),
  next_cursor: z.string().nullable().optional().default(null),
  issuer_score: z.number().optional(),
  maturity_date: z.string().nullable().optional(),
  late_penalty_accrued: z.number().nullable().optional(),
  sector_benchmark: SectorBenchmarkSchema.nullable().optional(),
  greylist: z
    .object({
      reason: z.string().nullable().optional(),
      clears_at: z.string().nullable().optional(),
    })
    .nullable()
    .optional(),
  attestation_summary: z
    .object({
      verified: z.number().optional(),
      total: z.number().optional(),
      invalidated: z.number().optional(),
    })
    .nullable()
    .optional(),
  debtor_hash: z.string().nullable().optional(),
  debtor_id: z.string().nullable().optional(),
  tranche_status: z
    .object({
      senior_pct: z.number(),
      junior_pct: z.number(),
      senior_filled: z.number(),
      junior_filled: z.number(),
      junior_yield_premium_bps: z.number(),
      is_settled: z.boolean(),
    })
    .nullable()
    .optional(),
  impact_report: z
    .object({
      type: z.enum(["environmental", "social", "governance", "combined"]),
      metrics_hash: z.string(),
      verified: z.boolean(),
      submitted_at: z.string().optional(),
    })
    .nullable()
    .optional(),
  debtor: z.string().nullable().optional(),
  is_disputed: z.boolean().optional(),
  is_settling: z.boolean().optional(),
  issuer_tier: z.enum(ISSUER_TIERS).nullable().optional(),
  has_recourse: z.boolean().optional(),
  recourse: z
    .object({
      status: z.enum(["posted", "triggered", "released"]),
      guarantee_amount: z.number(),
    })
    .nullable()
    .optional(),
});

export type Invoice = z.infer<typeof InvoiceSchema>;

export const InvoicesResponseSchema = z.object({
  invoices: z.array(InvoiceSchema),
  has_more: z.boolean(),
  next_cursor: z.string().nullable(),
});

export type InvoicesResponse = z.infer<typeof InvoicesResponseSchema>;

export const InvoiceInvestorEntrySchema = z.object({
  address: z.string(),
  amount: z.number(),
  timestamp: z.string(),
});

export const InvoiceDocumentEntrySchema = z.union([
  z.string(),
  z.object({
    cid: z.string(),
    type: z.string().optional(),
    file_name: z.string().optional(),
    size: z.number().optional(),
  }),
]);

export const InvoiceDetailSchema = InvoiceSchema.extend({
  description: z.string(),
  terms: z.string().optional(),
  terms_version: z.string().optional(),
  investors: z.array(InvoiceInvestorEntrySchema),
  document_url: z.string(),
  guarantee_percentage: z.number().nullable().optional(),
  cover_percentage: z.number().nullable().optional(),
  collateral_amount: z.number().nullable().optional(),
  documents: z.array(InvoiceDocumentEntrySchema).optional(),
  early_repayment: z
    .object({
      amount: z.number(),
      original_maturity_date: z.string(),
      new_settlement_date: z.string(),
    })
    .optional(),
  risk_rating: z
    .object({
      tier: InvoiceRiskTierSchema,
      score: z.number(),
      breakdown: z.object({
        seller_history: z.number(),
        invoice_age: z.number(),
        amount: z.number(),
        sector: z.number(),
      }),
    })
    .optional(),
});

export type InvoiceDetail = z.infer<typeof InvoiceDetailSchema>;

export const InvestInInvoiceResultSchema = z.object({
  success: z.boolean(),
  invested_amount: z.number(),
  tx_hash: z.string().optional(),
});

export type InvestInInvoiceResult = z.infer<typeof InvestInInvoiceResultSchema>;

export const PortfolioSummarySchema = z.object({
  total_invested: z.number(),
  total_yield_earned: z.number(),
  active_holdings_count: z.number(),
});

export type PortfolioSummary = z.infer<typeof PortfolioSummarySchema>;

export const InvestmentPositionSchema = z.object({
  invoice_id: z.string(),
  invoice_title: z.string(),
  committed_amount: z.number(),
  status: z.enum(["active", "settled", "expired", "defaulted"]),
  due_date: z.string().nullable().optional(),
  share_percent: z.number().nullable().optional(),
  key_id: z.string().optional(),
  key_title: z.string().optional(),
  quantity: z.number().optional(),
  lockup_expires_at: z.string().nullable().optional(),
  remaining_capacity: z.number().optional(),
  listed_quantity: z.number().optional(),
});

export const PortfolioResponseSchema = z.object({
  positions: z.array(InvestmentPositionSchema),
});

export type PortfolioResponse = z.infer<typeof PortfolioResponseSchema>;

export const PayoutRecordSchema = z.object({
  invoiceId: z.string(),
  sellerName: z.string(),
  amountInvested: z.number(),
  amountReceived: z.number(),
  yield: z.number(),
  settledAt: z.string(),
  transaction_hash: z.string().optional(),
  transactionHash: z.string().optional(),
});

export type PayoutRecord = z.infer<typeof PayoutRecordSchema>;

export const PayoutsResponseSchema = z.object({
  payouts: z.array(PayoutRecordSchema),
  has_more: z.boolean(),
  next_cursor: z.string().nullable(),
});

export type PayoutsResponse = z.infer<typeof PayoutsResponseSchema>;
