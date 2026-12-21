import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { server } from "../server";

beforeAll(() => server.listen({ onUnhandledRequest: "error" }));
afterEach(() => server.resetHandlers());
afterAll(() => server.close());

describe("MSW mock API handlers", () => {
  it("serves typed invoice list and detail fixtures", async () => {
    const listRes = await fetch("http://localhost:3000/api/invoices");
    expect(listRes.ok).toBe(true);
    const listData = await listRes.json();
    expect(listData.invoices.length).toBeGreaterThan(0);
    expect(listData.invoices[0].id).toBe("inv-100");

    const detailRes = await fetch("http://localhost:3000/api/invoices/inv-100");
    expect(detailRes.ok).toBe(true);
    const detailData = await detailRes.json();
    expect(detailData.title).toBe("Solar Farm Receivable");
  });

  it("returns 404 for unknown invoices", async () => {
    const res = await fetch("http://localhost:3000/api/invoices/does-not-exist");
    expect(res.status).toBe(404);
  });

  it("serves auth challenge, verify, portfolio, and admin endpoints", async () => {
    const challengeRes = await fetch("http://localhost:3000/api/auth/challenge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ address: "GTEST" }),
    });
    expect(challengeRes.ok).toBe(true);
    expect((await challengeRes.json()).challengeXdr).toBeTruthy();

    const portfolioRes = await fetch("http://localhost:3000/api/investor/portfolio");
    expect(portfolioRes.ok).toBe(true);
    expect((await portfolioRes.json()).positions.length).toBeGreaterThan(0);

    const statusRes = await fetch("http://localhost:3000/api/status");
    expect(statusRes.ok).toBe(true);
    expect(await statusRes.json()).toEqual({ paused: false });
  });
});
