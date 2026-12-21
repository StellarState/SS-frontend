import { afterEach, describe, expect, it, vi } from "vitest";
import {
  fetchSuitabilityAssessment,
  submitSuitabilityAssessment,
} from "@/lib/api/suitability";

function respond(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (body === undefined ? "" : JSON.stringify(body)),
    json: async () => body,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("suitability assessment API (#828)", () => {
  it("normalizes the server-scored result", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        respond(200, {
          tier: "moderate",
          score: 4,
          assessed_at: "2026-01-01T00:00:00Z",
          expires_at: "2026-07-01T00:00:00Z",
        }),
      ),
    );

    const result = await fetchSuitabilityAssessment();
    expect(result).toEqual({
      tier: "moderate",
      score: 4,
      assessedAt: "2026-01-01T00:00:00Z",
      expiresAt: "2026-07-01T00:00:00Z",
    });
  });

  it("returns null when the account has no assessment yet", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respond(404, {})));
    expect(await fetchSuitabilityAssessment()).toBeNull();
  });

  it("submits the raw answers for server scoring", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      respond(200, {
        tier: "aggressive",
        score: 8,
        assessed_at: "2026-02-01T00:00:00Z",
        expires_at: "2027-02-01T00:00:00Z",
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await submitSuitabilityAssessment({
      experience: "extensive",
      tolerance: "buy",
      income: "over15",
      horizon: "long",
    });

    expect(result.tier).toBe("aggressive");
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/me/suitability"),
      expect.objectContaining({ method: "POST" }),
    );
    const init = (fetchMock.mock.calls[0] as unknown[])[1] as { body: string };
    const body = JSON.parse(init.body) as {
      answers: Record<string, string>;
    };
    expect(body.answers).toEqual({
      experience: "extensive",
      tolerance: "buy",
      income: "over15",
      horizon: "long",
    });
  });

  it("rejects malformed server responses", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respond(200, { tier: "yolo" })));
    await expect(fetchSuitabilityAssessment()).rejects.toThrow(/malformed/i);
  });
});
