# React Query keys

All query and mutation keys come from one typed factory: `lib/queryKeys.ts`
(#852). `lib/somaQueryKeys.ts` has been merged into it.

## Rules

1. **Never write an inline key array in a hook.** Add a factory entry instead.
   The lint rule for `hooks/` and `lib/__tests__/queryKeys.test.ts` enforce it.
2. **Keys are hierarchical.** Each domain has an `all` (or `…All`) prefix, and
   detail keys extend it. Invalidating a prefix refreshes every key below it:

   ```ts
   queryClient.invalidateQueries({ queryKey: queryKeys.invoice.detail(id) });
   // also refreshes invoice.syndicate(id), invoice.cover(id, …), invoice.nav(id) …
   ```

3. **User-scoped keys include the account.** Pass the wallet address (for
   example from `useSessionAccount()`), so one account's cached data is never
   served to another:

   ```ts
   const account = useSessionAccount();
   useQuery({ queryKey: queryKeys.portfolio.byAccount(account), queryFn: fetchPortfolio });
   ```

4. **Mutations invalidate through shared targets.** `invalidationTargets`
   lists every view a change affects. Use `invalidateTargets` so all mutations
   of the same kind refresh the same views:

   ```ts
   onSuccess: (_data, { invoiceId }) =>
     invalidateTargets(queryClient, invalidationTargets.investment(invoiceId)),
   ```

## Domains

`invoices`, `invoice`, `secondaryMarket`, `limitOrders`, `pools`, `platform`,
`issuers`, `creatorKeys`, `portfolio`, `investor`, `wallet`, `kyc`, `account`,
`issuer`, `settlements`, `admin`, plus the flat Wave keys (`campaigns`,
`withholding`, `debtorHeadroom`, `attestations`, …).

## Invalidation targets

| Target             | Refreshes                                                                 |
| ------------------ | ------------------------------------------------------------------------- |
| `investment`       | invoice + sub-resources, funding progress, invoice lists, portfolio, onboarding bonus, all debtor headroom |
| `positionTransfer` | invoice, portfolio, secondary market                                      |
| `exit`             | invoice, invoice lists, portfolio, secondary market                       |
| `settlement`       | invoice, settleable invoice + list, settlements, every operator queue, issuer earnings, portfolio |
| `underwriting`     | invoice cover, underwriting positions                                     |

## Adding a key

1. Add a factory under the right domain in `lib/queryKeys.ts`. If it is
   user-scoped, take an `account` argument and put it in the key.
2. If a mutation changes it, add it to the relevant `invalidationTargets`
   entry (or add a new target), and cover it in
   `lib/__tests__/queryKeys.test.ts`.
