import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { screen, waitFor } from "@testing-library/react";
import { InvoiceCard } from "../invoice-card";
import { renderWithCardProviders } from "./render-with-card-providers";
import type { Invoice } from "@/lib/api/types";

function makeInvoice(grade?: "A" | "B" | "C" | "D"): Invoice {
  return {
    id: "inv-1",
    title: "Acme receivable",
    seller: "GABC",
    amount: 1000,
    raised: 0,
    investor_count: 0,
    status: "open",
    due_date: new Date("2030-01-01T00:00:00.000Z").toISOString(),
    has_more: false,
    next_cursor: null,
    ...(grade ? { risk_rating: { tier: grade } } : {}),
  };
}

function respond(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (body === undefined ? "" : JSON.stringify(body)),
    json: async () => body,
  };
}

function stubAssessment(overrides: Record<string, unknown> = {}) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      String(url).includes("/me/suitability")
        ? respond(200, {
            tier: "moderate",
            score: 4,
            assessed_at: "2026-01-01T00:00:00Z",
            expires_at: "2030-01-01T00:00:00Z",
            ...overrides,
          })
        : respond(404, {}),
    ),
  );
}

beforeEach(() => {
  vi.unstubAllGlobals();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("InvoiceCard suitability gate (#391, #828)", () => {
  it("locks a grade-D invoice for a moderate investor and names the required tier", async () => {
    stubAssessment();
    renderWithCardProviders(<InvoiceCard invoice={makeInvoice("D")} />);
    expect(await screen.findByRole("button", { name: "Locked" })).toBeDisabled();
    expect(screen.getByTestId("suitability-lock")).toHaveTextContent("Requires risk profile: Aggressive or higher");
  });

  it("allows a grade-C invoice for a moderate investor", async () => {
    stubAssessment();
    renderWithCardProviders(<InvoiceCard invoice={makeInvoice("C")} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Invest" })).toBeEnabled());
  });

  it("never gates unrated invoices", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respond(404, {})));
    renderWithCardProviders(<InvoiceCard invoice={makeInvoice()} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Invest" })).toBeEnabled());
  });

  it("locks every investment when the assessment has expired", async () => {
    stubAssessment({ expires_at: "2020-01-01T00:00:00Z" });
    renderWithCardProviders(<InvoiceCard invoice={makeInvoice("A")} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Locked" })).toBeDisabled());
  });

  it("ignores edits to browser storage", async () => {
    stubAssessment({ tier: "conservative" });
    localStorage.setItem("ss-suitability-tier", "aggressive");
    renderWithCardProviders(<InvoiceCard invoice={makeInvoice("D")} />);
    await waitFor(() => expect(screen.getByRole("button", { name: "Locked" })).toBeDisabled());
  });
});
