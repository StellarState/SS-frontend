import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { PayoutDestinationsPanel } from "../PayoutDestinationsPanel";
import { DESTINATIONS_STORAGE_KEY } from "@/lib/destinations";

const VALID = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";

function respond(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (body === undefined ? "" : JSON.stringify(body)),
    json: async () => body,
  };
}

function remoteDestination(overrides: Record<string, unknown> = {}) {
  return {
    id: "d1",
    label: "Bank",
    address: VALID,
    requires_memo: false,
    confirmed: true,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-02T00:00:00Z",
    ...overrides,
  };
}

async function addDestination(user: ReturnType<typeof userEvent.setup>, options: {
  label: string;
  address: string;
  memo?: string;
  requiresMemo?: boolean;
}) {
  await user.click(screen.getByTestId("add-destination-trigger"));
  await user.type(screen.getByTestId("destination-label"), options.label);
  await user.type(screen.getByTestId("destination-address"), options.address);
  if (options.requiresMemo) {
    await user.click(screen.getByTestId("requires-memo"));
    if (options.memo) await user.type(screen.getByTestId("destination-memo"), options.memo);
  }
  await user.click(screen.getByTestId("save-destination"));
}

describe("PayoutDestinationsPanel (#827)", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("rejects invalid addresses with an inline error", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respond(200, { items: [] })));
    const user = userEvent.setup();
    render(<PayoutDestinationsPanel />);
    await addDestination(user, { label: "Bank", address: "not-an-address" });

    expect(await screen.findByTestId("address-error")).toHaveTextContent(/invalid/i);
    expect(screen.getByTestId("no-saved-destinations")).toBeInTheDocument();
  });

  it("requires a confirmation code before a new destination is saved", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(respond(200, { items: [] }))
      .mockResolvedValueOnce(
        respond(200, remoteDestination({ confirmed: false, updated_at: "2026-03-01T00:00:00Z" })),
      )
      .mockResolvedValueOnce(respond(200, remoteDestination({ confirmed: true })));
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(<PayoutDestinationsPanel />);
    await addDestination(user, { label: "Bank", address: VALID });

    expect(await screen.findByTestId("confirm-form-new")).toBeInTheDocument();
    expect(screen.queryByTestId(/^picker-select-/)).not.toBeInTheDocument();

    await user.type(screen.getByTestId("confirmation-code"), "123456");
    await user.click(screen.getByTestId("submit-confirmation"));

    await waitFor(() => expect(screen.getByText("Confirmed")).toBeInTheDocument());
    expect(screen.getByTestId("last-changed-d1")).toHaveTextContent(/last changed/i);
    expect(screen.getByTestId(/^picker-select-/)).toBeEnabled();
  });

  it("warns when a destination requires a memo and none is provided", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        respond(200, {
          items: [remoteDestination({ id: "d1", label: "Exchange", requires_memo: true, memo: "" })],
        }),
      ),
    );
    render(<PayoutDestinationsPanel />);

    expect(await screen.findAllByText(/Memo required, none provided/)).not.toHaveLength(0);
    expect(screen.getByTestId(/^memo-warning-/)).toBeInTheDocument();
    expect(screen.getByTestId("last-changed-d1")).toBeInTheDocument();
  });

  it("removes a deleted destination from the picker after confirmation", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(respond(200, { items: [remoteDestination()] }))
      .mockResolvedValueOnce(respond(204, undefined));
    vi.stubGlobal("fetch", fetchMock);

    const user = userEvent.setup();
    render(<PayoutDestinationsPanel />);
    await waitFor(() => expect(screen.getByTestId(/^picker-select-/)).toBeInTheDocument());

    await user.click(screen.getByTestId(/^delete-/));
    expect(await screen.findByTestId(/^confirm-form-/)).toBeInTheDocument();

    await user.type(screen.getByTestId("confirmation-code"), "123456");
    await user.click(screen.getByTestId("submit-confirmation"));

    await waitFor(() => expect(screen.queryByTestId(/^picker-select-/)).not.toBeInTheDocument());
  });

  it("offers to import legacy browser entries and shows them for review", async () => {
    localStorage.setItem(
      DESTINATIONS_STORAGE_KEY,
      JSON.stringify([
        {
          id: "legacy-1",
          label: "Legacy bank",
          address: VALID,
          requiresMemo: false,
          confirmed: true,
          createdAt: "2025-01-01T00:00:00Z",
        },
      ]),
    );
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respond(200, { items: [] })));

    render(<PayoutDestinationsPanel />);

    expect(await screen.findByTestId("destination-migration")).toBeInTheDocument();
    expect(screen.getByTestId("migrate-destinations")).toBeInTheDocument();
    expect(screen.getByTestId("dismiss-migration")).toBeInTheDocument();
  });
});
