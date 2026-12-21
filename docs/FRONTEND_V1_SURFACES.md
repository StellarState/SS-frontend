# Frontend V1 finance surface contract

Issues #594, #595, #596, #597 and #662 add investor and admin surfaces to
`SS-frontend`. This repository is frontend-only, so the API routes below are a
contract the backend must provide. The UI never invents data: if a route is
missing or rejects, the affected panel renders an explicit unavailable state.

## #597 Portfolio concentration

`usePortfolioConcentration(tab, threshold)` derives groups from
`usePortfolio()`. No extra endpoint is required, but open positions may carry
the optional fields below. Missing values are grouped as `Unspecified`.

```ts
interface ConcentrationPosition {
  invoice_id: string;
  committed_amount: number;
  status: "active" | "settled" | "expired" | "defaulted";
  debtor?: string | null;
  jurisdiction?: string | null;
  maturity_bucket?: string | null;
  lockup_expires_at?: string | null;
}
```

- Tabs: `debtor`, `jurisdiction`, `maturity`.
- `maturity` uses `maturity_bucket` when present, otherwise it is derived from
  `lockup_expires_at` into `Matured`, `0 to 30 days`, `31 to 90 days`,
  `91 to 365 days` or `Over 1 year`.
- Shares are outstanding principal divided by total open principal, rounded to
  two decimals. Rounding drift goes to the largest group so each tab sums to
  exactly 100%.
- A group is flagged when its share is strictly greater than the threshold,
  which defaults to 25%.
- No open positions renders the empty state and no treemap.

## #596 Vault reconciliation

`GET /admin/vaults/reconciliation` returns:

```ts
interface VaultReconciliationData {
  contract_balance: number;
  checked_at: string;
  vaults: Array<{
    invoice_id: string;
    invoice_title?: string;
    balance: number;
    lifetime_in: number;
    lifetime_out: number;
    status: "open" | "funded" | "closed" | "settled" | "defaulted";
  }>;
}
```

- `difference = contract_balance - sum(vault.balance)`.
- A zero difference (within `1e-9`) shows the pass state. Any other value shows
  fail with the signed difference.
- Vaults on `closed` or `settled` invoices with a positive balance are
  highlighted as stale.
- The table sorts by `balance`, `lifetime_in` or `lifetime_out`, descending by
  default, and the Refresh button refetches the snapshot.

## #595 Issuer netting

`GET /issuer/netting/invoices` returns `NettingInvoice[]`:

```ts
interface NettingInvoice {
  id: string;
  title: string;
  debtor: string;
  direction: "payable" | "receivable";
  amount: number;
  status: "open" | "funded" | "settled" | "disputed";
  investors: Array<{ address: string; amount: number }>;
}
```

`GET /issuer/netting/agreements` returns `NettingAgreement[]`, adding `id`,
`creditor`, `status`, `issuerConsent`, `debtorConsent` and `createdAt`.

- `settled` and `disputed` invoices cannot be selected. The wizard shows why.
- `grossPayable` and `grossReceivable` sum only selectable invoices.
- `netAmount = abs(grossPayable - grossReceivable)`; the larger side pays.
- The allocation table distributes the net across investors of the paying
  side, proportional to each investor's share of each invoice. The last row
  absorbs rounding drift so the total equals the net amount.
- `Settle` is enabled only when status is `pending` and both parties consent.
- `Cancel` is disabled once an agreement is `settled` or `cancelled`.

Write routes:

- `POST /issuer/netting/agreements`
- `POST /issuer/netting/agreements/:id/consent` with `{ party, consent }`
- `POST /issuer/netting/agreements/:id/settle`
- `POST /issuer/netting/agreements/:id/cancel`

## #594 Descending-rate auction

`GET /invoices/:id/rate-auction` returns `null` on 404, otherwise:

```ts
interface RateAuctionData {
  invoice_id: string;
  status: "active" | "closed_filled" | "closed_unfilled";
  start_rate: number;
  max_rate: number;
  step_bps: number;
  step_seconds: number;
  started_at: string;
  funded_percent: number;
}
```

- The ladder runs from `start_rate` to `max_rate` in `step_bps / 100` steps,
  capped at 200 steps.
- The current step is derived from elapsed time since `started_at`. One local
  one-second interval drives the rate and countdown, and it stops on close.
- The commit form shows the rate it will lock and sends `locked_rate` to
  `POST /invoices/:id/rate-auction/commit`.
- Closed filled and closed unfilled outcomes disable the form. Unfilled
  auctions show refund guidance.

## #662 Investor savings goals

Goals and their confirmed allocations are investor-authored data with no
backend route yet, so `useSavingsGoals` persists them in `localStorage` under
`ss_savings_goals` and `ss_savings_goal_allocations`, the same approach already
used for saved views. Every progress, pace, status and recommendation rule
lives in `lib/savingsGoals` and is unit tested.

```ts
interface SavingsGoal {
  id: string;
  name: string;
  targetAmount: number;
  targetDate: string;
  riskTier: "A" | "B" | "C" | "D";
  currency: string;
  state: "active" | "paused";
  createdAt: string;
  updatedAt: string;
}
```

- Progress counts confirmed allocations only. Pending commitments are reported
  separately and never move the bar.
- Pace divides the confirmed total by the days since creation and projects a
  completion date, so the projection moves after each logged investment.
- A goal is missed once its target date has fully passed, short of the target,
  and is not paused. Completed and missed goals surface a one-line notification.
- Recommendations match invoices that are open, carry the goal's risk tier and
  have capacity left; an unrated invoice never matches a risk-tiered goal.
- Only active goals recommend invoices. Paused, completed and missed goals do
  not. Goals can be paused, resumed, edited and deleted.

## Failure behavior

Every new hook surfaces `isError`, and each view renders an explicit
unavailable message. There is no mock fallback, so a missing backend route is
visible in review rather than hidden behind invented numbers.

## #686 Invoice insurance and claims

`GET /invoices/:id/insurance` returns provider, policy, premium, limit,
deductible, status, claim history and any post-resolution protection terms.
`POST /invoices/:id/insurance/claims` accepts multipart incident date,
description, signed evidence and the user's signed-evidence attestation. The
service must verify policy eligibility and evidence signatures; the checkbox
is not proof of authenticity. Open claims are refreshed until resolved, after
which the returned protection terms are shown.

## #683 Collateral health and top-up

`GET /invoices/:id/collateral` includes required/posted value, warning,
liquidation and minimum-withdrawal ratios, current band, and supported
top-up-source IDs with available balances. Top-ups use
`POST /invoices/:id/collateral/topup` with `{ amount, source }`; withdrawals
use `POST /invoices/:id/collateral/withdraw` with `{ amount }`. The client
blocks withdrawals if the minimum ratio is missing or the preview would breach
it. The contract must re-read health and enforce the same threshold atomically.

## #681 Partial settlement allocations

`GET /issuer/partial-settlements` returns payment obligations, outstanding
principal/fees/reserve, investor principal positions, proposals and final
receipts. `POST /issuer/partial-settlements/preview` accepts the payment and
principal/fee/reserve split and returns per-investor distribution rows.
Proposals use `POST /issuer/partial-settlements/proposals`; a distinct
authorized issuer approves through
`POST /issuer/partial-settlements/proposals/:id/approve`. The service must
enforce exact totals, distribution rounding, approval authority and prevent
self-approval before emitting an immutable settlement receipt.

## #684 Covenant breach cure and voting

`GET /issuer/covenant-breaches` returns evidence, proposals and the covenant
timeline. `POST /issuer/covenant-breaches/:id/proposals` accepts a waiver,
extension or restructuring with proposed terms and evidence. Investors vote
through `POST /issuer/covenant-proposals/:id/votes`. The API owns position
principal weights, eligible principal, quorum policy, expiry and final outcome;
the client only visualizes returned weighted totals and disables expired
actions. The service records outcomes and timeline events atomically.
## #765 AML screening review

`GET /admin/screening?status=POTENTIAL_MATCH|CLEARED|CONFIRMED&cursor=…`
returns cursor pages containing masked subject references, provider, check and
queue timestamps, match strength, matched fields, KYC summary and existing
reviewer/note. Clear or confirm uses
`POST /admin/screening/:id/decision` with `{ decision, note }`. The service
must enforce admin access, persist reviewer identity and note, and retain the
match/audit history. Queue age warnings use `queued_at` (falling back to
`checked_at` only for older responses).

## #766 Admin dispute resolution

`GET /admin/disputes?status=…&age=under_sla|over_sla&invoice_id=…&cursor=…`
returns case pages with claimant/respondent, invoice summary, evidence,
timeline, SLA target and a server-generated on-chain resolution preview.
Actions use `POST /admin/disputes/:id/actions` with `action` and required
`rationale`. The API assigns the authenticated reviewer, checks current state,
records the rationale and creates timeline entries; it must re-evaluate the
proposed on-chain action before execution.

## #687 Secondary offer negotiation

`GET /marketplace/offers/quote?invoice_id=…` returns fair value and available
quantity; `GET /marketplace/offers?direction=incoming|outgoing&status=…`
returns active offers and cancelled/rejected/expired history. Offer creation
uses `POST /marketplace/offers/intent`, then the wallet signs `unsigned_xdr`
and the client sends it to `POST /marketplace/offers/:id/submit`. Accept uses
the corresponding `/accept/intent` and `/accept` pair. Reject and cancel use
`POST /marketplace/offers/:id/{reject|cancel}`. The service must verify the
signer, network, counterparty, available quantity and expiry; client rules only
prevent obviously invalid submissions.

## #685 Underwriter public profiles

`GET /underwriters/:address/profile?viewer=…` returns aggregate capacity,
active cover, settled/defaulted outcome counts, losses absorbed, stake history
and slashing history, plus viewer-specific follow preferences. Reputation is
settled outcomes divided by resolved outcomes; it is unavailable before the
first resolution. Follow and status alerts use
`PUT /investor/underwriters/:address/follow` with `{ followed,
alerts_enabled }`. Aggregates and alert delivery remain server-owned.
