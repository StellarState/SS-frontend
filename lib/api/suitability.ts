/**
 * Server-scored suitability assessments (#828).
 *
 *   GET  /me/suitability  -> 200 { tier, score, assessed_at, expires_at } | 404
 *   POST /me/suitability  { answers: { experience, tolerance, income, horizon } }
 *                         -> { tier, score, assessed_at, expires_at }
 *
 * Answers are submitted to the backend for scoring so the stored result
 * follows the account, cannot be edited in the browser, and carries an
 * expiry the UI uses to force a reassessment.
 */

import {
  type Answers,
  type QuestionId,
  type SuitabilityAssessment,
  type SuitabilityTier,
} from "@/lib/suitability";
import { apiClient, ApiError, isNotFound } from "./shared";

const PATH = "/me/suitability";

function isTier(value: unknown): value is SuitabilityTier {
  return value === "conservative" || value === "moderate" || value === "aggressive";
}

function toAssessment(raw: unknown): SuitabilityAssessment {
  const value = (raw ?? {}) as Record<string, unknown>;
  const tier = value.tier ?? value.result;
  if (!isTier(tier)) throw new ApiError(500, "Malformed suitability response");
  return {
    tier,
    score: typeof value.score === "number" ? value.score : 0,
    assessedAt:
      typeof value.assessedAt === "string"
        ? value.assessedAt
        : typeof value.assessed_at === "string"
          ? value.assessed_at
          : new Date(0).toISOString(),
    expiresAt:
      typeof value.expiresAt === "string"
        ? value.expiresAt
        : typeof value.expires_at === "string"
          ? value.expires_at
          : new Date(0).toISOString(),
  };
}

export async function fetchSuitabilityAssessment(
  signal?: AbortSignal,
): Promise<SuitabilityAssessment | null> {
  try {
    const payload = await apiClient.get<unknown>(PATH, {
      credentials: "include",
      cache: "no-store",
      signal,
    });
    return toAssessment(payload);
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

export async function submitSuitabilityAssessment(
  answers: Answers,
): Promise<SuitabilityAssessment> {
  const payload: Record<string, string> = {};
  for (const [key, value] of Object.entries(answers)) {
    if (typeof value === "string") payload[key as QuestionId] = value;
  }
  const response = await apiClient.post<unknown>(
    PATH,
    { answers: payload },
    { credentials: "include" },
  );
  return toAssessment(response);
}
