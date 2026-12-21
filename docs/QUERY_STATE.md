# QueryState: loading, empty and error states

`components/common/QueryState.tsx` renders the three non-success states of a
data view consistently, so a failed request never leaves a blank area.

## Usage

```tsx
import { QueryState } from "@/components/common/QueryState";

function InvoiceList() {
  const query = useInvoicesQuery();

  return (
    <QueryState
      query={query}
      loading={<InvoiceListSkeleton />}
      empty={{
        title: "No invoices yet",
        description: "Publish your first invoice to start raising funds.",
        action: <Link href="/seller/publish">Publish an invoice</Link>,
      }}
      errorTitle="Couldn't load invoices"
    >
      {(invoices) => <InvoiceTable invoices={invoices} />}
    </QueryState>
  );
}
```

## How a state is chosen

| Condition                                   | Renders                                   |
| ------------------------------------------- | ----------------------------------------- |
| `query.isLoading`                           | `loading` slot (default: skeleton rows)   |
| `query.isError` and no data                 | `error` slot (default: alert with retry)  |
| no data, or `isEmpty(data)` returns true    | `empty` slot (default: generic message)   |
| otherwise                                   | `children(data)`                          |

If a background refetch fails while data is cached, the cached data stays on
screen.

## Props

- `query`: any React Query result (`useQuery`, `useInfiniteQuery`). Only
  `data`, `isLoading`, `isError`, `error`, `isFetching` and `refetch` are read.
- `loading`: node shown during the first load.
- `empty`: `{ title, description?, action? }` or any node. **Always say what
  the user can do next** in the description or action.
- `error`: `({ error, retry, isRetrying }) => ReactNode` to replace the panel.
- `errorTitle`: title of the default error panel.
- `isEmpty`: custom emptiness check. The default treats `null`, `[]` and
  infinite-query results whose pages hold only empty arrays as empty.

## Accessibility

- Loading renders `aria-busy="true"` and a visually hidden `role="status"`.
- The error panel uses `role="alert"` so screen readers announce it right away.
- The retry button is disabled and labelled "Retrying…" while a refetch runs.

## Building blocks

`QueryStateSkeleton`, `QueryStateEmpty` and `QueryStateError` are exported so
a view can wrap them in its own card or header (see
`TopInvestorsLeaderboard`, `PlatformActivityFeed`).

## Migrated views

- Marketplace: `TopInvestorsLeaderboard`, `PlatformActivityFeed`
- Dashboard: `WalletActivityFeed`
- Admin: `AdminMetricsDashboard`
