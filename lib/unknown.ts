/**
 * Narrowing helpers for values that cross a trust boundary as `unknown`
 * (API JSON, JWT payloads, caught errors, persisted storage).
 *
 * Issue #854: application code must not use explicit `any`. Instead of
 * casting an unvalidated payload to a domain type, read it through these
 * helpers: each one checks the runtime shape and falls back to a safe
 * default when the value is missing or of the wrong type.
 */

export type UnknownRecord = Record<string, unknown>;

/** True when `value` is a non-null, non-array object. */
export function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The record itself when `value` is one, otherwise an empty record. */
export function asRecord(value: unknown): UnknownRecord {
  return isRecord(value) ? value : {};
}

/**
 * First of `keys` present on `record` with a non-null value, mirroring the
 * `record.a ?? record.b ?? fallback` alias chains the API normalizers use
 * for snake_case/camelCase field spellings.
 */
export function firstDefined(
  record: UnknownRecord,
  keys: readonly string[],
): unknown {
  for (const key of keys) {
    const value = record[key];
    if (value !== undefined && value !== null) return value;
  }
  return undefined;
}

/** String value, or `fallback`. Numbers are stringified (ids, amounts). */
export function stringFrom(value: unknown, fallback = ""): string {
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return fallback;
}

export function stringField(
  record: UnknownRecord,
  keys: readonly string[],
  fallback = "",
): string {
  return stringFrom(firstDefined(record, keys), fallback);
}

export function nullableStringField(
  record: UnknownRecord,
  keys: readonly string[],
): string | null {
  const value = firstDefined(record, keys);
  if (value === undefined) return null;
  const text = stringFrom(value, "");
  return text === "" && typeof value !== "string" ? null : text;
}

export function optionalStringField(
  record: UnknownRecord,
  keys: readonly string[],
): string | undefined {
  const value = nullableStringField(record, keys);
  return value === null ? undefined : value;
}

/** Finite number, parsing numeric strings; `fallback` otherwise. */
export function numberFrom(value: unknown, fallback = 0): number {
  if (typeof value === "number") return Number.isFinite(value) ? value : fallback;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

export function numberField(
  record: UnknownRecord,
  keys: readonly string[],
  fallback = 0,
): number {
  return numberFrom(firstDefined(record, keys), fallback);
}

export function nullableNumberField(
  record: UnknownRecord,
  keys: readonly string[],
): number | null {
  const value = firstDefined(record, keys);
  if (value === undefined) return null;
  if (typeof value !== "number" && typeof value !== "string") return null;
  const parsed = numberFrom(value, Number.NaN);
  return Number.isFinite(parsed) ? parsed : null;
}

export function optionalNumberField(
  record: UnknownRecord,
  keys: readonly string[],
): number | undefined {
  const value = nullableNumberField(record, keys);
  return value === null ? undefined : value;
}

/** Boolean value; the strings "true"/"false" are honoured, else `fallback`. */
export function booleanFrom(value: unknown, fallback = false): boolean {
  if (typeof value === "boolean") return value;
  if (value === "true") return true;
  if (value === "false") return false;
  return fallback;
}

export function booleanField(
  record: UnknownRecord,
  keys: readonly string[],
  fallback = false,
): boolean {
  return booleanFrom(firstDefined(record, keys), fallback);
}

export function optionalBooleanField(
  record: UnknownRecord,
  keys: readonly string[],
): boolean | undefined {
  const value = firstDefined(record, keys);
  if (value === undefined) return undefined;
  if (typeof value !== "boolean" && value !== "true" && value !== "false") {
    return undefined;
  }
  return booleanFrom(value);
}

/** Array value, or an empty array. Elements stay `unknown` for the caller. */
export function arrayFrom(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function arrayField(
  record: UnknownRecord,
  keys: readonly string[],
): unknown[] {
  return arrayFrom(firstDefined(record, keys));
}

/** Nested record field, or `null` when absent / not an object. */
export function recordField(
  record: UnknownRecord,
  keys: readonly string[],
): UnknownRecord | null {
  const value = firstDefined(record, keys);
  return isRecord(value) ? value : null;
}

/**
 * One of `allowed` when the field holds that exact string, else `fallback`.
 * Use for status/tier unions instead of casting the raw string.
 */
export function enumField<T extends string>(
  record: UnknownRecord,
  keys: readonly string[],
  allowed: readonly T[],
  fallback: T,
): T {
  const value = firstDefined(record, keys);
  for (const option of allowed) {
    if (value === option) return option;
  }
  return fallback;
}

/** Human-readable message from a caught `unknown`, or `fallback`. */
export function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "string" && error) return error;
  if (isRecord(error)) {
    const message = error.message ?? error.error;
    if (typeof message === "string" && message) return message;
  }
  return fallback;
}
