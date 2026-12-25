/**
 * Centralized formatting helpers (#840, #841).
 *
 * Every screen must format through these helpers so the same value renders
 * identically everywhere, and so locale / time zone can be applied in one
 * place. Helpers are pure: pass `locale` (and `timeZone` for dates) or use the
 * preference-aware wrappers in `@/src/i18n/formatting`.
 */

export { formatStellarAmount, roundStellar, STELLAR_DECIMALS } from "./withholding";

/** Default display locale used on the server and before preferences load. */
export const DEFAULT_LOCALE = "en-US";

/** Default display time zone, matching the server render. */
export const DEFAULT_TIME_ZONE = "UTC";

/**
 * Decimal places shown per asset code. A single map keeps amounts consistent
 * across screens; unknown assets fall back to two decimals.
 */
export const ASSET_DECIMALS: Readonly<Record<string, number>> = {
  XLM: 2,
  USDC: 2,
  USD: 2,
  EUR: 2,
  EURC: 2,
  NGNC: 2,
};

export type FormatLocale = string | undefined;

export function assetDecimals(asset: string): number {
  return ASSET_DECIMALS[(asset || "").toUpperCase()] ?? 2;
}

export function resolveLocale(locale?: FormatLocale): string {
  return locale && locale.length > 0 ? locale : DEFAULT_LOCALE;
}

export function resolveTimeZone(timeZone?: string): string {
  return timeZone && timeZone.length > 0 ? timeZone : DEFAULT_TIME_ZONE;
}

/**
 * Converts a loose numeric input to a number. `null`, `undefined` and
 * non-numeric strings become `NaN` so callers can show their fallback.
 */
export function toFiniteNumber(value: number | string | bigint | null | undefined): number {
  if (value === null || value === undefined) return NaN;
  if (typeof value === "bigint") return Number(value);
  if (typeof value === "string" && value.trim() === "") return NaN;
  const num = typeof value === "string" ? Number(value) : value;
  return typeof num === "number" && Number.isFinite(num) ? num : NaN;
}

function withThousands(num: number, locale: string, decimals: number): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num);
}

function formatFixedAmount(
  amount: number | string | bigint | null | undefined,
  asset: string,
  decimals: number,
  locale?: FormatLocale
): string {
  const code = asset.toUpperCase();
  const num = toFiniteNumber(amount);
  if (Number.isNaN(num)) {
    return `${(0).toFixed(decimals)}${code ? ` ${code}` : ""}`;
  }
  const formatted = withThousands(num, resolveLocale(locale), decimals);
  return code ? `${formatted} ${code}` : formatted;
}

/**
 * Formats an XLM amount with thousand separators, two decimals and an
 * " XLM" suffix. Invalid input falls back to "0.00 XLM".
 */
export function formatXLM(
  amount: number | string | bigint | null | undefined,
  locale?: FormatLocale
): string {
  return formatFixedAmount(amount, "XLM", assetDecimals("XLM"), locale);
}

export const formatXlm = formatXLM;

/**
 * Formats a USDC amount with thousand separators, two decimals and a
 * " USDC" suffix. Invalid input falls back to "0.00 USDC".
 */
export function formatUsdc(
  amount: number | string | null | undefined,
  locale?: FormatLocale
): string {
  return formatFixedAmount(amount, "USDC", assetDecimals("USDC"), locale);
}

export const formatUSDC = formatUsdc;

/**
 * Formats an amount with the decimals configured for its asset code.
 */
export function formatAsset(
  amount: number | string | null | undefined,
  asset: string,
  locale?: FormatLocale
): string {
  return formatFixedAmount(amount, asset || "", assetDecimals(asset), locale);
}

/**
 * Formats a value as currency in the given locale. Unknown currency codes
 * degrade to a plain number with the code as suffix instead of throwing.
 */
export function formatCurrency(
  amount: number | string | null | undefined,
  currency: string = "USD",
  locale?: FormatLocale
): string {
  const code = (currency || "USD").toUpperCase();
  const num = toFiniteNumber(amount);
  const safe = Number.isNaN(num) ? 0 : num;
  try {
    return new Intl.NumberFormat(resolveLocale(locale), {
      style: "currency",
      currency: code,
    }).format(safe);
  } catch {
    return withThousands(safe, resolveLocale(locale), 2) + (code ? ` ${code}` : "");
  }
}

/**
 * Formats a percentage value that is already expressed in percent units
 * (8.25 -> "8.25%"). Missing or non-finite values render "N/A".
 */
export function formatPercent(
  value: number | string | null | undefined,
  locale?: FormatLocale
): string {
  const num = toFiniteNumber(value);
  if (Number.isNaN(num)) return "N/A";
  return `${new Intl.NumberFormat(resolveLocale(locale), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num)}%`;
}

/**
 * Formats a number with `Intl.NumberFormat`. Missing or invalid input becomes 0.
 */
export function formatNumber(
  value: number | string | null | undefined,
  options?: Intl.NumberFormatOptions,
  locale?: FormatLocale
): string {
  const num = toFiniteNumber(value);
  return new Intl.NumberFormat(resolveLocale(locale), options).format(
    Number.isNaN(num) ? 0 : num
  );
}

function toDate(date: Date | string | number | null | undefined): Date | null {
  if (date === null || date === undefined || date === "") return null;
  const dateObj = date instanceof Date ? date : new Date(date);
  return Number.isNaN(dateObj.getTime()) ? null : dateObj;
}

function dateOptionsWithTimeZone(
  options: Intl.DateTimeFormatOptions | undefined,
  timeZone: string | undefined
): Intl.DateTimeFormatOptions {
  const opts: Intl.DateTimeFormatOptions = { ...(options ?? {}) };
  if (timeZone) {
    try {
      // Throws RangeError for unknown IANA names; keep the caller's options.
      new Intl.DateTimeFormat(DEFAULT_LOCALE, { timeZone }).format(0);
      opts.timeZone = timeZone;
    } catch {
      // Invalid time zone: fall back to the runtime default.
    }
  }
  return opts;
}

/**
 * Formats a date with `Intl.DateTimeFormat`. Invalid dates return an empty
 * string. Pass `timeZone` to pin output (and avoid server/client drift).
 */
export function formatDate(
  date: Date | string | number | null | undefined,
  options?: Intl.DateTimeFormatOptions,
  locale?: FormatLocale,
  timeZone?: string
): string {
  const dateObj = toDate(date);
  if (!dateObj) return "";
  const opts = dateOptionsWithTimeZone(options, timeZone);
  return new Intl.DateTimeFormat(resolveLocale(locale), opts).format(dateObj);
}

export function formatDateShort(
  date: Date | string | number | null | undefined,
  locale?: FormatLocale,
  timeZone?: string
): string {
  return formatDate(
    date,
    { year: "numeric", month: "2-digit", day: "2-digit" },
    locale,
    timeZone
  );
}

export function formatDateTime(
  date: Date | string | number | null | undefined,
  locale?: FormatLocale,
  timeZone?: string
): string {
  return formatDate(
    date,
    {
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    },
    locale,
    timeZone
  );
}

/**
 * Formats a date-time together with its time zone name so deadlines are
 * unambiguous for users in other time zones.
 */
export function formatDateWithTimeZone(
  date: Date | string | number | null | undefined,
  timeZone?: string,
  locale?: FormatLocale,
  options?: Intl.DateTimeFormatOptions
): string {
  return formatDate(
    date,
    {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZoneName: "short",
      ...(options ?? {}),
    },
    locale,
    timeZone
  );
}

/** Alias for deadline displays: date, time and time zone name. */
export const formatDeadline = formatDateWithTimeZone;
