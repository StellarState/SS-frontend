/**
 * Production web-vitals reporting (#879).
 *
 * Every Core Web Vital measured in a real user's browser is:
 *   - recorded as a Sentry breadcrumb (context for any later error),
 *   - captured as a Sentry warning when it is rated "poor", tagged with the
 *     metric and route so regressions show up in monitoring,
 *   - beaconed to NEXT_PUBLIC_WEB_VITALS_ENDPOINT when that is configured.
 *
 * Thresholds follow web.dev's "good" / "needs improvement" boundaries and match
 * the Lighthouse budgets in lighthouserc.json.
 */

import * as Sentry from "@sentry/react";

export type VitalName = "LCP" | "CLS" | "INP" | "FCP" | "TTFB" | "FID";
export type VitalRating = "good" | "needs-improvement" | "poor";

export interface VitalMetric {
  id: string;
  name: string;
  value: number;
  rating?: VitalRating;
  navigationType?: string;
}

/** [good upper bound, poor lower bound] per metric (ms, CLS unitless). */
export const VITAL_THRESHOLDS: Record<VitalName, readonly [number, number]> = {
  LCP: [2500, 4000],
  CLS: [0.1, 0.25],
  INP: [200, 500],
  FCP: [1800, 3000],
  TTFB: [800, 1800],
  FID: [100, 300],
};

export function isVitalName(name: string): name is VitalName {
  return name in VITAL_THRESHOLDS;
}

export function rateVital(name: VitalName, value: number): VitalRating {
  const [good, poor] = VITAL_THRESHOLDS[name];
  if (value <= good) return "good";
  if (value <= poor) return "needs-improvement";
  return "poor";
}

export interface VitalPayload {
  name: VitalName;
  value: number;
  rating: VitalRating;
  id: string;
  route: string;
  navigationType?: string;
}

/** Normalises a metric; returns null for metrics we do not track. */
export function buildVitalPayload(metric: VitalMetric, route: string): VitalPayload | null {
  if (!isVitalName(metric.name) || !Number.isFinite(metric.value)) return null;
  const value = metric.name === "CLS" ? Math.round(metric.value * 1000) / 1000 : Math.round(metric.value);
  return {
    name: metric.name,
    value,
    rating: metric.rating ?? rateVital(metric.name, metric.value),
    id: metric.id,
    route,
    navigationType: metric.navigationType,
  };
}

export interface ReportOptions {
  endpoint?: string;
  sendBeacon?: (url: string, body: string) => boolean;
}

export function reportWebVital(metric: VitalMetric, route: string, options: ReportOptions = {}): VitalPayload | null {
  const payload = buildVitalPayload(metric, route);
  if (!payload) return null;

  try {
    Sentry.addBreadcrumb({
      category: "web-vital",
      message: `${payload.name} ${payload.value} (${payload.rating})`,
      level: payload.rating === "poor" ? "warning" : "info",
      data: { ...payload },
    });
    if (payload.rating === "poor") {
      Sentry.captureMessage(`Poor ${payload.name} on ${payload.route}`, {
        level: "warning",
        tags: { web_vital: payload.name, web_vital_rating: payload.rating, route: payload.route },
        extra: { ...payload },
      });
    }
  } catch {
    // Monitoring must never affect the page.
  }

  const endpoint = options.endpoint ?? process.env.NEXT_PUBLIC_WEB_VITALS_ENDPOINT;
  if (endpoint) {
    const body = JSON.stringify(payload);
    const send =
      options.sendBeacon ??
      (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function"
        ? (url: string, data: string) => navigator.sendBeacon(url, data)
        : undefined);
    try {
      send?.(endpoint, body);
    } catch {
      // Ignore delivery failures.
    }
  }

  return payload;
}
