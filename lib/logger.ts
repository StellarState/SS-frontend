/**
 * Client-side logger (#857).
 *
 * The single place in the app allowed to write to the console. Every entry:
 *  - is filtered by level (debug is silenced in production),
 *  - has Stellar addresses, secrets, JWTs and bearer tokens redacted,
 *  - and, for errors, is forwarded to Sentry with its context.
 *
 * Direct `console.*` calls elsewhere are blocked by the `no-console` lint rule.
 */

import * as Sentry from "@sentry/react";
import { scrubData, scrubString } from "@/src/monitoring/sentry";

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface LogEntry {
  level: LogLevel;
  message: string;
  timestamp: string;
  data?: unknown;
}

const LEVEL_ORDER: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

function isLogLevel(value: unknown): value is LogLevel {
  return typeof value === "string" && value in LEVEL_ORDER;
}

/**
 * Lowest level that is written. Defaults to `info` in production and `debug`
 * elsewhere; `NEXT_PUBLIC_LOG_LEVEL` overrides both.
 */
export function getMinLogLevel(): LogLevel {
  const configured = process.env.NEXT_PUBLIC_LOG_LEVEL?.toLowerCase();
  if (isLogLevel(configured)) return configured;
  return process.env.NODE_ENV === "production" ? "info" : "debug";
}

export function shouldLog(level: LogLevel, minLevel: LogLevel = getMinLogLevel()): boolean {
  return LEVEL_ORDER[level] >= LEVEL_ORDER[minLevel];
}

/** Redacts addresses, secrets and tokens from a message or structured value. */
export function redact<T>(value: T): T {
  if (typeof value === "string") return scrubString(value) as T;
  if (value instanceof Error) {
    const copy = new Error(scrubString(value.message));
    copy.name = value.name;
    copy.stack = value.stack ? scrubString(value.stack) : undefined;
    return copy as T;
  }
  return scrubData(value);
}

export function createLogEntry(level: LogLevel, message: string, data?: unknown): LogEntry {
  return {
    level,
    message: redact(message),
    timestamp: new Date().toISOString(),
    data: data === undefined ? undefined : redact(data),
  };
}

export function formatLogEntry(entry: LogEntry): string {
  return `[${entry.timestamp}] [${entry.level.toUpperCase()}] ${entry.message}`;
}

function write(entry: LogEntry): void {
  const line = formatLogEntry(entry);
  const extra = entry.data ?? "";
  switch (entry.level) {
    case "debug":
      console.debug(line, extra);
      break;
    case "info":
      console.info(line, extra);
      break;
    case "warn":
      console.warn(line, extra);
      break;
    case "error":
      console.error(line, extra);
      break;
  }
}

function reportToMonitoring(entry: LogEntry, original: unknown): void {
  try {
    const extra = { message: entry.message, data: entry.data };
    if (original instanceof Error) {
      Sentry.captureException(redact(original), { extra, tags: { source: "logger" } });
    } else {
      Sentry.captureMessage(entry.message, { level: "error", extra, tags: { source: "logger" } });
    }
  } catch {
    // Monitoring must never break the caller.
  }
}

function log(level: LogLevel, message: string, data?: unknown): void {
  if (!shouldLog(level)) return;
  const entry = createLogEntry(level, message, data);
  write(entry);
  if (level === "error") reportToMonitoring(entry, data);
}

export function logDebug(message: string, data?: unknown): void {
  log("debug", message, data);
}

export function logInfo(message: string, data?: unknown): void {
  log("info", message, data);
}

export function logWarn(message: string, data?: unknown): void {
  log("warn", message, data);
}

export function logError(message: string, error?: unknown): void {
  log("error", message, error);
}

export const logger = {
  debug: logDebug,
  info: logInfo,
  warn: logWarn,
  error: logError,
};
