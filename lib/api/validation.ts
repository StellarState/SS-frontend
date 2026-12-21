/**
 * Runtime Zod validation for API responses (#863).
 *
 * Validates payloads at the API boundary, reports schema mismatches to Sentry
 * without including sensitive data, and throws an `ApiValidationError` naming
 * the failing field(s).
 */

import type { z } from "zod";
import { Sentry, scrubData, scrubString } from "@/src/monitoring/sentry";
import { ApiValidationError } from "./shared";

export interface ValidationIssueSummary {
  field: string;
  code: string;
  message: string;
}

/**
 * Validate an unknown API response against a Zod schema.
 *
 * On mismatch:
 * 1. Extracts the failing field path(s) without raw payload values.
 * 2. Reports the contract mismatch to Sentry with scrubbed metadata.
 * 3. Throws `ApiValidationError` (an `ApiError` subclass) naming the failing field.
 */
export function validateApiResponse<T>(
  schema: z.ZodType<T>,
  data: unknown,
  endpoint: string,
): T {
  const result = schema.safeParse(data);
  if (result.success) {
    return result.data;
  }

  const issues: ValidationIssueSummary[] = result.error.issues.map((issue) => ({
    field: issue.path.length > 0 ? issue.path.join(".") : "(root)",
    code: issue.code,
    message: scrubString(issue.message),
  }));

  const fields = Array.from(new Set(issues.map((issue) => issue.field)));
  const first = issues[0];
  const message = first
    ? `Invalid API response from ${endpoint} at "${first.field}": ${first.message}`
    : `Invalid API response from ${endpoint}`;

  try {
    Sentry.captureMessage(message, {
      level: "warning",
      tags: {
        api_contract_mismatch: "true",
        endpoint: scrubString(endpoint),
      },
      extra: scrubData({
        endpoint,
        fields,
        issues: issues.slice(0, 10),
      }),
    });
  } catch {
    // Monitoring is best-effort and must never mask validation errors.
  }

  throw new ApiValidationError(endpoint, fields, message);
}
