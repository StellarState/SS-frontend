/**
 * Shared HTTP client and internals for all domain-specific API clients under lib/api.
 *
 * Domain modules import from here instead of the barrel (lib/api/index.ts) so
 * re-exporting them cannot introduce circular imports.
 */

import { assertProductionCredential } from "@/lib/sandbox/credentials";

/**
 * Single source of truth for the API base URL.
 * Configured via `NEXT_PUBLIC_API_URL` and defaulting to `/api`.
 */
export const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "/api";

/**
 * Default timeout applied to every API request (15 seconds).
 * Prevents slow or stalled requests from hanging indefinitely.
 */
export const DEFAULT_REQUEST_TIMEOUT_MS = 15_000;

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly details?: unknown;

  constructor(
    status: number,
    message: string,
    options?: { code?: string; details?: unknown },
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = options?.code;
    this.details = options?.details;
  }
}

export class ApiTimeoutError extends ApiError {
  readonly isTimeout = true;

  constructor(timeoutMs: number = DEFAULT_REQUEST_TIMEOUT_MS) {
    super(
      408,
      `Request timed out after ${Math.round(timeoutMs / 1000)}s. Please try again.`,
      { code: "TIMEOUT" },
    );
    this.name = "ApiTimeoutError";
  }
}

export class ApiValidationError extends ApiError {
  readonly fields: string[];

  constructor(endpoint: string, fields: string[], message?: string) {
    const fieldList = fields.length > 0 ? fields.join(", ") : "response";
    super(502, message ?? `Invalid API response from ${endpoint}: ${fieldList}`, {
      code: "VALIDATION_ERROR",
      details: { endpoint, fields },
    });
    this.name = "ApiValidationError";
    this.fields = fields;
  }
}

export class ApiNotFoundError extends ApiError {
  constructor(message = "Not found") {
    super(404, message, { code: "NOT_FOUND" });
    this.name = "ApiNotFoundError";
  }
}

export class ApiForbiddenError extends ApiError {
  constructor(message = "Admin access required") {
    super(403, message, { code: "FORBIDDEN" });
    this.name = "ApiForbiddenError";
  }
}

export class ApiConflictError extends ApiError {
  readonly isConflict = true as const;

  constructor(message: string) {
    super(409, message, { code: "CONFLICT" });
    this.name = "ApiConflictError";
  }
}

export function isApiConflictError(error: unknown): error is ApiConflictError {
  return (
    error instanceof Error &&
    (error as Partial<ApiConflictError>).isConflict === true
  );
}

export function isTimeoutError(error: unknown): error is ApiTimeoutError {
  return error instanceof ApiTimeoutError;
}

export function isCancelledError(error: unknown): boolean {
  if (typeof DOMException !== "undefined" && error instanceof DOMException && error.name === "AbortError") {
    return true;
  }
  return error instanceof Error && error.name === "AbortError";
}

/** Read a JSON response once, tolerating an empty body, test mocks without .text(), and non-JSON errors. */
export async function readApiJson<T>(response: Response): Promise<T> {
  if (typeof response.text === "function") {
    const body = await response.text();
    if (!body) return {} as T;
    try {
      return JSON.parse(body) as T;
    } catch {
      throw new ApiError(response.status, "Malformed API response");
    }
  }
  if (typeof response.json === "function") {
    try {
      return (await response.json()) as T;
    } catch {
      throw new ApiError(response.status, "Malformed API response");
    }
  }
  return {} as T;
}

export function isNotFound(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}

export function authHeaders(token?: string): Record<string, string> {
  // Sandbox keys (ss_test_…) must never reach production (#696).
  assertProductionCredential(token);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function readJson(res: Response): Promise<unknown> {
  try {
    return await res.json();
  } catch {
    return null;
  }
}

export function asRecord(payload: unknown): Record<string, unknown> {
  if (typeof payload !== "object" || payload === null) return {};
  return payload as Record<string, unknown>;
}

export function stringFrom(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

export function numberFrom(value: unknown, fallback = 0): number {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export interface ApiRequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  token?: string;
  headers?: HeadersInit;
  body?: unknown;
  signal?: AbortSignal;
  timeoutMs?: number;
  credentials?: RequestCredentials;
  cache?: RequestCache;
  referrerPolicy?: ReferrerPolicy;
  baseUrl?: string;
  parseAs?: "json" | "text" | "void" | "raw";
}

function toHeaderRecord(headers?: HeadersInit): Record<string, string> {
  const result: Record<string, string> = {};
  if (!headers) return result;
  if (typeof Headers !== "undefined" && headers instanceof Headers) {
    headers.forEach((value, key) => {
      result[key] = value;
    });
    return result;
  }
  if (Array.isArray(headers)) {
    for (const [key, value] of headers) {
      result[key] = value;
    }
    return result;
  }
  return { ...headers };
}

function hasHeader(headers: Record<string, string>, name: string): boolean {
  const lower = name.toLowerCase();
  return Object.keys(headers).some((k) => k.toLowerCase() === lower);
}

function extractErrorDetails(payload: unknown): { message?: string; code?: string } {
  if (typeof payload !== "object" || payload === null) return {};
  const record = payload as Record<string, unknown>;
  const nestedError =
    typeof record.error === "object" && record.error !== null
      ? (record.error as Record<string, unknown>)
      : null;

  const message =
    (typeof record.message === "string" && record.message.trim()) ||
    (nestedError && typeof nestedError.message === "string" && nestedError.message.trim()) ||
    (typeof record.error === "string" && record.error.trim()) ||
    (typeof record.detail === "string" && record.detail.trim()) ||
    undefined;

  const code =
    (typeof record.code === "string" && record.code) ||
    (nestedError && typeof nestedError.code === "string" && nestedError.code) ||
    undefined;

  return { message, code };
}

function createAbortError(): Error {
  if (typeof DOMException !== "undefined") {
    return new DOMException("The operation was aborted.", "AbortError") as unknown as Error;
  }
  const err = new Error("The operation was aborted.");
  err.name = "AbortError";
  return err;
}

/**
 * Shared HTTP client used by all API modules.
 *
 * - Resolves paths against `API_BASE`
 * - Applies `authHeaders(token)` consistently
 * - Enforces `DEFAULT_REQUEST_TIMEOUT_MS` and forwards caller `AbortSignal`
 * - Maps HTTP, network, and timeout failures to `ApiError`
 */
export async function apiRequest<T = unknown>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const {
    method = "GET",
    token,
    headers: customHeaders,
    body,
    signal,
    timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS,
    credentials,
    cache,
    referrerPolicy,
    baseUrl = API_BASE,
    parseAs = "json",
  } = options;

  if (signal?.aborted) {
    throw createAbortError();
  }

  const url =
    path.startsWith("http://") || path.startsWith("https://")
      ? path
      : `${baseUrl}${path.startsWith("/") ? path : `/${path}`}`;

  const mergedHeaders = toHeaderRecord(customHeaders);
  for (const [key, value] of Object.entries(authHeaders(token))) {
    if (!hasHeader(mergedHeaders, key)) {
      mergedHeaders[key] = value;
    }
  }

  let preparedBody: BodyInit | undefined;
  if (body !== undefined && body !== null) {
    if (
      typeof body === "string" ||
      (typeof FormData !== "undefined" && body instanceof FormData) ||
      (typeof Blob !== "undefined" && body instanceof Blob) ||
      (typeof URLSearchParams !== "undefined" && body instanceof URLSearchParams) ||
      (typeof ArrayBuffer !== "undefined" && body instanceof ArrayBuffer)
    ) {
      preparedBody = body as BodyInit;
    } else {
      if (!hasHeader(mergedHeaders, "Content-Type")) {
        mergedHeaders["Content-Type"] = "application/json";
      }
      preparedBody = JSON.stringify(body);
    }
  }

  const controller = new AbortController();
  let timedOut = false;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  if (timeoutMs > 0 && Number.isFinite(timeoutMs)) {
    timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
  }

  const onCallerAbort = () => {
    controller.abort();
  };
  signal?.addEventListener("abort", onCallerAbort, { once: true });

  try {
    const init: RequestInit = {
      method,
      headers: mergedHeaders,
      signal: controller.signal,
    };
    if (preparedBody !== undefined) init.body = preparedBody;
    if (credentials !== undefined) init.credentials = credentials;
    if (cache !== undefined) init.cache = cache;
    if (referrerPolicy !== undefined) init.referrerPolicy = referrerPolicy;

    const response = await fetch(url, init);

    if (!response.ok) {
      let parsedErrorBody: unknown = null;
      try {
        if (typeof response.text === "function") {
          const text = await response.text();
          if (text) {
            try {
              parsedErrorBody = JSON.parse(text);
            } catch {
              parsedErrorBody = { message: text };
            }
          }
        } else if (typeof response.json === "function") {
          parsedErrorBody = await response.json();
        }
      } catch {
        parsedErrorBody = null;
      }

      const { message, code } = extractErrorDetails(parsedErrorBody);
      throw new ApiError(
        response.status,
        message ?? `Request failed with status ${response.status}`,
        { code, details: parsedErrorBody },
      );
    }

    if (parseAs === "raw") {
      return response as unknown as T;
    }
    if (parseAs === "void" || response.status === 204) {
      return undefined as T;
    }
    if (parseAs === "text") {
      return (await response.text()) as unknown as T;
    }
    return await readApiJson<T>(response);
  } catch (error) {
    if (timedOut && !signal?.aborted) {
      throw new ApiTimeoutError(timeoutMs);
    }
    if (signal?.aborted || isCancelledError(error)) {
      throw isCancelledError(error) ? error : createAbortError();
    }
    if (error instanceof ApiError) {
      throw error;
    }
    throw new ApiError(
      0,
      error instanceof Error ? error.message : "Network request failed",
    );
  } finally {
    if (timeoutId !== undefined) clearTimeout(timeoutId);
    signal?.removeEventListener("abort", onCallerAbort);
  }
}

export const apiClient = {
  request: apiRequest,
  get: <T = unknown>(
    path: string,
    options?: Omit<ApiRequestOptions, "method" | "body">,
  ) => apiRequest<T>(path, { ...options, method: "GET" }),
  post: <T = unknown>(
    path: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, "method" | "body">,
  ) => apiRequest<T>(path, { ...options, method: "POST", body }),
  put: <T = unknown>(
    path: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, "method" | "body">,
  ) => apiRequest<T>(path, { ...options, method: "PUT", body }),
  patch: <T = unknown>(
    path: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, "method" | "body">,
  ) => apiRequest<T>(path, { ...options, method: "PATCH", body }),
  delete: <T = unknown>(
    path: string,
    options?: Omit<ApiRequestOptions, "method">,
  ) => apiRequest<T>(path, { ...options, method: "DELETE" }),
};
