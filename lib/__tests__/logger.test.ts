import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const captureException = vi.fn();
const captureMessage = vi.fn();

vi.mock("@sentry/react", () => ({
  captureException: (...args: unknown[]) => captureException(...args),
  captureMessage: (...args: unknown[]) => captureMessage(...args),
}));

import {
  logDebug,
  logError,
  logInfo,
  logWarn,
  redact,
  shouldLog,
  getMinLogLevel,
} from "../logger";

const ADDRESS = "GBRPYHIL2CI3FNQ4BXLFMNDLFJUNPU2HY3ZMFSHONUCEOASW7QC7OX2H";
const JWT = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.c2lnbmF0dXJl";

describe("lib/logger", () => {
  beforeEach(() => {
    captureException.mockReset();
    captureMessage.mockReset();
    vi.spyOn(console, "debug").mockImplementation(() => {});
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  describe("level filtering", () => {
    it("orders levels debug < info < warn < error", () => {
      expect(shouldLog("debug", "info")).toBe(false);
      expect(shouldLog("info", "info")).toBe(true);
      expect(shouldLog("warn", "info")).toBe(true);
      expect(shouldLog("error", "warn")).toBe(true);
      expect(shouldLog("info", "error")).toBe(false);
    });

    it("silences debug logs in production", () => {
      vi.stubEnv("NODE_ENV", "production");
      expect(getMinLogLevel()).toBe("info");
      logDebug("hidden");
      expect(console.debug).not.toHaveBeenCalled();
      logInfo("visible");
      expect(console.info).toHaveBeenCalledTimes(1);
    });

    it("writes debug logs outside production", () => {
      vi.stubEnv("NODE_ENV", "development");
      logDebug("shown");
      expect(console.debug).toHaveBeenCalledTimes(1);
    });

    it("honours NEXT_PUBLIC_LOG_LEVEL", () => {
      vi.stubEnv("NEXT_PUBLIC_LOG_LEVEL", "error");
      logWarn("dropped");
      expect(console.warn).not.toHaveBeenCalled();
      logError("kept", new Error("boom"));
      expect(console.error).toHaveBeenCalledTimes(1);
    });

    it("ignores an invalid NEXT_PUBLIC_LOG_LEVEL", () => {
      vi.stubEnv("NEXT_PUBLIC_LOG_LEVEL", "verbose");
      vi.stubEnv("NODE_ENV", "production");
      expect(getMinLogLevel()).toBe("info");
    });
  });

  describe("redaction", () => {
    it("redacts Stellar addresses and JWTs in messages", () => {
      logInfo(`wallet ${ADDRESS} token ${JWT}`);
      const line = vi.mocked(console.info).mock.calls[0][0] as string;
      expect(line).not.toContain(ADDRESS);
      expect(line).not.toContain(JWT);
    });

    it("redacts sensitive keys in structured data", () => {
      const result = redact({ token: "abc", nested: { address: ADDRESS } });
      expect(JSON.stringify(result)).not.toContain("abc");
      expect(JSON.stringify(result)).not.toContain(ADDRESS);
    });

    it("redacts error messages without mutating the original", () => {
      const original = new Error(`failed for ${ADDRESS}`);
      const scrubbed = redact(original);
      expect(scrubbed.message).not.toContain(ADDRESS);
      expect(original.message).toContain(ADDRESS);
    });
  });

  describe("monitoring", () => {
    it("sends errors to Sentry with context", () => {
      logError("Investment failed", new Error("rejected"));
      expect(captureException).toHaveBeenCalledTimes(1);
      const [err, ctx] = captureException.mock.calls[0];
      expect((err as Error).message).toBe("rejected");
      expect(ctx).toMatchObject({ extra: { message: "Investment failed" }, tags: { source: "logger" } });
    });

    it("sends non-Error failures as messages", () => {
      logError("Something odd", { code: 42 });
      expect(captureMessage).toHaveBeenCalledWith(
        "Something odd",
        expect.objectContaining({ level: "error" }),
      );
    });

    it("does not report info or warn to Sentry", () => {
      logInfo("fine");
      logWarn("careful");
      expect(captureException).not.toHaveBeenCalled();
      expect(captureMessage).not.toHaveBeenCalled();
    });

    it("never throws when monitoring fails", () => {
      captureException.mockImplementation(() => {
        throw new Error("sentry down");
      });
      expect(() => logError("x", new Error("y"))).not.toThrow();
    });
  });
});
