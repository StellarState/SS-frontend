import { describe, it, expect, vi, beforeEach } from "vitest";

const addBreadcrumb = vi.fn();
const captureMessage = vi.fn();
vi.mock("@sentry/react", () => ({
  addBreadcrumb: (...a: unknown[]) => addBreadcrumb(...a),
  captureMessage: (...a: unknown[]) => captureMessage(...a),
}));

import { buildVitalPayload, rateVital, reportWebVital, VITAL_THRESHOLDS } from "../webVitals";

describe("lib/webVitals", () => {
  beforeEach(() => {
    addBreadcrumb.mockReset();
    captureMessage.mockReset();
  });

  it("rates metrics at the web.dev boundaries", () => {
    expect(VITAL_THRESHOLDS.LCP).toEqual([2500, 4000]);
    expect(rateVital("LCP", 2500)).toBe("good");
    expect(rateVital("LCP", 2501)).toBe("needs-improvement");
    expect(rateVital("LCP", 4001)).toBe("poor");
    expect(rateVital("CLS", 0.1)).toBe("good");
    expect(rateVital("CLS", 0.3)).toBe("poor");
    expect(rateVital("INP", 200)).toBe("good");
  });

  it("normalises values and ignores unknown or invalid metrics", () => {
    expect(buildVitalPayload({ id: "1", name: "LCP", value: 1234.56 }, "/")).toMatchObject({
      name: "LCP",
      value: 1235,
      rating: "good",
      route: "/",
    });
    expect(buildVitalPayload({ id: "2", name: "CLS", value: 0.12345 }, "/")?.value).toBe(0.123);
    expect(buildVitalPayload({ id: "3", name: "Next.js-hydration", value: 10 }, "/")).toBeNull();
    expect(buildVitalPayload({ id: "4", name: "LCP", value: Number.NaN }, "/")).toBeNull();
  });

  it("keeps the rating supplied by the browser", () => {
    expect(buildVitalPayload({ id: "1", name: "LCP", value: 100, rating: "poor" }, "/")?.rating).toBe("poor");
  });

  it("records every metric as a breadcrumb", () => {
    reportWebVital({ id: "1", name: "FCP", value: 900 }, "/marketplace", { endpoint: "" });
    expect(addBreadcrumb).toHaveBeenCalledWith(
      expect.objectContaining({ category: "web-vital", level: "info" }),
    );
    expect(captureMessage).not.toHaveBeenCalled();
  });

  it("captures poor metrics with route and metric tags", () => {
    reportWebVital({ id: "1", name: "LCP", value: 6000 }, "/marketplace", { endpoint: "" });
    expect(captureMessage).toHaveBeenCalledWith(
      "Poor LCP on /marketplace",
      expect.objectContaining({
        level: "warning",
        tags: { web_vital: "LCP", web_vital_rating: "poor", route: "/marketplace" },
      }),
    );
  });

  it("beacons to the configured endpoint", () => {
    const sendBeacon = vi.fn(() => true);
    reportWebVital({ id: "1", name: "TTFB", value: 300 }, "/", { endpoint: "https://vitals.example", sendBeacon });
    expect(sendBeacon).toHaveBeenCalledWith("https://vitals.example", expect.stringContaining('"name":"TTFB"'));
  });

  it("never throws when monitoring fails", () => {
    addBreadcrumb.mockImplementation(() => {
      throw new Error("down");
    });
    expect(() => reportWebVital({ id: "1", name: "LCP", value: 1 }, "/", { endpoint: "" })).not.toThrow();
  });
});
