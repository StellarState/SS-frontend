import { hasAdminRole } from "@/lib/adminAuth";

export type AdminSessionRole = "admin" | "non-admin" | null;

const SESSION_COOKIE_NAMES = ["ss_session", "auth_token", "stellarsettle.auth-session"] as const;

/**
 * Resolves the admin session role from a raw JWT or JSON-encoded session cookie.
 */
export function resolveAdminRoleFromToken(token: string | null | undefined): AdminSessionRole {
  if (!token) return null;
  const trimmed = token.trim();
  if (!trimmed) return null;

  let jwt = trimmed;
  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as { jwt?: unknown };
      if (typeof parsed.jwt !== "string" || !parsed.jwt) {
        return null;
      }
      jwt = parsed.jwt;
    } catch {
      return null;
    }
  }

  return hasAdminRole(jwt) ? "admin" : "non-admin";
}

/**
 * Reads the initial admin session role from a cookie store (server-side).
 */
export function getAdminRoleFromCookies(
  getCookie: (name: string) => { value: string } | undefined
): AdminSessionRole {
  for (const name of SESSION_COOKIE_NAMES) {
    const cookie = getCookie(name);
    if (cookie?.value) {
      const role = resolveAdminRoleFromToken(cookie.value);
      if (role !== null) {
        return role;
      }
    }
  }
  return null;
}
