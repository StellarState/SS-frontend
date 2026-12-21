# Shared Test Utilities and Data Factories

Centralized test helpers live under `lib/testing/` so tests do not duplicate
provider trees, object literals, or wallet/auth stubs.

## `renderWithProviders`

Wraps a component or page in all application providers (`I18nextProvider`,
`ThemeProvider`, `QueryClientProvider`, `WalletProvider`,
`NetworkMismatchProvider`, `AuthProvider`, `CurrencyProvider`,
`AccreditationProvider`, `PreferencesProvider`, and `ConfirmProvider`) with a
fresh non-retrying `QueryClient` and a stubbed FX rate fetcher.

```tsx
import { screen } from "@testing-library/react";
import { renderWithProviders } from "@/lib/testing";

it("renders the page", () => {
  const { queryClient } = renderWithProviders(<MyPage />);
  expect(screen.getByRole("heading")).toBeInTheDocument();
});
```

Options:
- `queryClient`: supply a pre-configured `QueryClient`
- `fetchRate`: override the `CurrencyProvider` XLM/USD rate fetcher
- `withWallet`: set `false` when testing without `WalletProvider`
- `withAuth`: set `false` when mocking `@/context/AuthContext` directly

## Data Factories

All factories return fully typed domain objects matching `@/lib/api` and
`@/lib/portfolio`, with `Partial<T>` overrides:

- `makeInvoice(overrides?)` -> `Invoice`
- `makeInvoiceDetail(overrides?)` -> `InvoiceDetail`
- `makeInvestment(overrides?)` -> `InvestmentPosition`
- `makeUser(overrides?)` -> `AdminUserRow`
- `makeExtendedUser(overrides?)` -> `AdminUserRowExtended`
- `makeAccountProfile(overrides?)` -> `AccountProfile`
- `resetFactorySequence()` -> resets deterministic ID numbering

When an API interface changes, update the corresponding factory in
`lib/testing/factories.ts` once instead of editing every test file.

## Wallet & Auth Test Doubles

- `createWalletDouble(overrides?)` -> `WalletContextValue` with Vitest spies
- `createAuthDouble(overrides?)` -> `AuthContextType` with Vitest spies
- `DEFAULT_TEST_WALLET_ADDRESS` -> valid test Stellar public key
