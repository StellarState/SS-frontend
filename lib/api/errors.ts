/**
 * Raised by API helpers when the server reports the resource is absent, so
 * callers can render a 404 state instead of a generic failure.
 */
export class ApiNotFoundError extends Error {
  readonly status: number;

  constructor(message = "Not found") {
    super(message);
    this.name = "ApiNotFoundError";
    this.status = 404;
  }
}

/** Reads a server-provided error message, falling back to a generic one. */
export async function readErrorMessage(
  res: Response,
  fallback: string,
): Promise<string> {
  try {
    const payload = await res.json();
    const message = payload?.message ?? payload?.error;
    return typeof message === "string" && message.length > 0
      ? message
      : fallback;
  } catch {
    return fallback;
  }
}

export interface ApiConflictError extends Error {
  isConflict: true;
}

export function isApiConflictError(error: unknown): error is ApiConflictError {
  return (
    error instanceof Error &&
    (error as Partial<ApiConflictError>).isConflict === true
  );
}

export function conflictError(message: string): ApiConflictError {
  const error = new Error(message) as ApiConflictError;
  error.name = "ApiConflictError";
  error.isConflict = true;
  return error;
}

/** Raised when the server rejects an admin-only call with 403. */
export class ApiForbiddenError extends Error {
  readonly status: number;

  constructor(message = "Admin access required") {
    super(message);
    this.name = "ApiForbiddenError";
    this.status = 403;
  }
}

export async function readAccountError(
  res: Response,
  fallback: string,
): Promise<never> {
  if (res.status === 403) throw new ApiForbiddenError("Not allowed");
  throw new Error(await readErrorMessage(res, fallback));
}

export async function readConflictErrorMessage(
  res: Response,
  fallback: string,
): Promise<string> {
  try {
    const payload = await res.json();
    const message = payload?.message ?? payload?.error;
    return typeof message === "string" && message.length > 0
      ? message
      : fallback;
  } catch {
    return fallback;
  }
}

/** Coerces an API value to a finite number, or null when it is not one. */
export function toFiniteNumberOrNull(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

export function finiteOr(value: unknown, fallback = 0): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}

/** Stroop precision: Stellar amounts carry 7 decimal places. */
export function roundStroops(value: number): number {
  return Math.round(value * 1e7) / 1e7;
}
