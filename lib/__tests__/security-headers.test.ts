import { createHash } from "node:crypto";
import { describe, it, expect } from "vitest";
import { buildPreferencesScript } from "@/lib/preferences-script";
import {
  PREFERENCES_SCRIPT_SHA256,
  buildCspDirectives,
  buildCspHeader,
  getSecurityHeaders,
} from "@/lib/security-headers.mjs";
import nextConfig from "../../next.config.mjs";

describe("Security Headers & CSP (#797)", () => {
  it("computes the exact SHA-256 hash of buildPreferencesScript()", () => {
    const expectedHash =
      "sha256-" +
      createHash("sha256").update(buildPreferencesScript()).digest("base64");

    expect(PREFERENCES_SCRIPT_SHA256).toBe(expectedHash);
  });

  it("includes required framing, content-type, referrer, and permissions headers", async () => {
    const rules = await nextConfig.headers();
    expect(rules).toHaveLength(1);
    expect(rules[0].source).toBe("/(.*)");

    const byKey = new Map(rules[0].headers.map((h) => [h.key, h.value]));

    expect(byKey.get("X-Frame-Options")).toBe("DENY");
    expect(byKey.get("X-Content-Type-Options")).toBe("nosniff");
    expect(byKey.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(byKey.get("Permissions-Policy")).toContain("camera=()");
    expect(byKey.get("Permissions-Policy")).toContain("microphone=()");
    expect(byKey.get("Permissions-Policy")).toContain("geolocation=()");
  });

  it("emits CSP in Content-Security-Policy-Report-Only mode", () => {
    const headers = getSecurityHeaders({ isDev: false });
    const cspReportOnly = headers.find(
      (h) => h.key === "Content-Security-Policy-Report-Only"
    );
    const enforcedCsp = headers.find((h) => h.key === "Content-Security-Policy");

    expect(cspReportOnly).toBeDefined();
    expect(enforcedCsp).toBeUndefined();
  });

  it("covers API, Stellar Horizon, Sentry, fonts, and preferences script hash in CSP", () => {
    const csp = buildCspHeader({
      apiUrl: "https://api.stellarsettle.com/v1",
      isDev: false,
    });

    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain(`'${PREFERENCES_SCRIPT_SHA256}'`);
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).toContain("https://api.stellarsettle.com");
    expect(csp).toContain("https://horizon-testnet.stellar.org");
    expect(csp).toContain("https://horizon.stellar.org");
    expect(csp).toContain("https://*.ingest.sentry.io");
    expect(csp).toContain("https://fonts.googleapis.com");
    expect(csp).toContain("https://fonts.gstatic.com");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
  });

  it("includes unsafe-eval only in development mode", () => {
    const devDirectives = buildCspDirectives({ isDev: true });
    const prodDirectives = buildCspDirectives({ isDev: false });

    const devScript = devDirectives.find((d) => d.startsWith("script-src "));
    const prodScript = prodDirectives.find((d) => d.startsWith("script-src "));

    expect(devScript).toContain("'unsafe-eval'");
    expect(prodScript).not.toContain("'unsafe-eval'");
  });
});
