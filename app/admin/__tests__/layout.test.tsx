import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { AdminLayoutShell } from "@/components/admin/AdminLayoutShell";
import * as AuthHook from "@/hooks/useAuth";
import { getAdminRoleFromCookies, resolveAdminRoleFromToken } from "@/lib/adminSession";

let mockPathname = "/admin/invoices";

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
}));

vi.mock("@/hooks/useAuth", () => ({
  useAuth: vi.fn(),
}));

function makeToken(role: string) {
  const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = btoa(JSON.stringify({ sub: "user-1", role }));
  return `${header}.${payload}.sig`;
}

describe("AdminLayoutShell (issue #867)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPathname = "/admin/invoices";
  });

  it("renders a loading skeleton without flashing admin content while auth initializes", () => {
    vi.mocked(AuthHook.useAuth).mockReturnValue({
      jwt: null,
      address: null,
      isConnecting: false,
      isInitializing: true,
      loginWithWallet: vi.fn(),
      logout: vi.fn(),
    });

    render(
      <AdminLayoutShell>
        <div data-testid="secret-admin-content">Admin Secret</div>
      </AdminLayoutShell>
    );

    expect(screen.getByTestId("admin-layout-loading")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveAttribute("aria-busy", "true");
    expect(screen.queryByTestId("secret-admin-content")).not.toBeInTheDocument();
  });

  it("renders a signed-out prompt with wallet connect action when no session exists", () => {
    const loginWithWallet = vi.fn().mockResolvedValue(undefined);
    vi.mocked(AuthHook.useAuth).mockReturnValue({
      jwt: null,
      address: null,
      isConnecting: false,
      isInitializing: false,
      loginWithWallet,
      logout: vi.fn(),
    });

    render(
      <AdminLayoutShell>
        <div data-testid="secret-admin-content">Admin Secret</div>
      </AdminLayoutShell>
    );

    expect(screen.getByTestId("admin-signed-out")).toBeInTheDocument();
    expect(screen.getByText("Admin Sign-In Required")).toBeInTheDocument();
    expect(screen.queryByTestId("secret-admin-content")).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId("admin-connect-wallet"));
    expect(loginWithWallet).toHaveBeenCalledTimes(1);
  });

  it("renders an access-denied card for signed-in non-admin users", () => {
    vi.mocked(AuthHook.useAuth).mockReturnValue({
      jwt: makeToken("investor"),
      address: "GUSER123",
      isConnecting: false,
      isInitializing: false,
      loginWithWallet: vi.fn(),
      logout: vi.fn(),
    });

    render(
      <AdminLayoutShell>
        <div data-testid="secret-admin-content">Admin Secret</div>
      </AdminLayoutShell>
    );

    expect(screen.getByTestId("unauthorized-card")).toBeInTheDocument();
    expect(screen.getByText("Access Denied")).toBeInTheDocument();
    expect(screen.queryByTestId("secret-admin-content")).not.toBeInTheDocument();
  });

  it("renders shared admin navigation, breadcrumbs, and children for admin users", () => {
    vi.mocked(AuthHook.useAuth).mockReturnValue({
      jwt: makeToken("admin"),
      address: "GADMIN123",
      isConnecting: false,
      isInitializing: false,
      loginWithWallet: vi.fn(),
      logout: vi.fn(),
    });

    render(
      <AdminLayoutShell>
        <div data-testid="secret-admin-content">Admin Secret</div>
      </AdminLayoutShell>
    );

    expect(screen.getByTestId("admin-layout-shell")).toBeInTheDocument();
    expect(screen.getByTestId("admin-navigation")).toBeInTheDocument();
    expect(screen.getByTestId("admin-breadcrumbs")).toBeInTheDocument();
    expect(screen.getByTestId("secret-admin-content")).toBeInTheDocument();

    const breadcrumbs = screen.getByTestId("admin-breadcrumbs");
    expect(breadcrumbs).toHaveTextContent("Admin");
    expect(breadcrumbs).toHaveTextContent("Invoices");

    const nav = screen.getByTestId("admin-navigation");
    expect(nav.querySelector('a[href="/admin/invoices"]')).toHaveAttribute(
      "aria-current",
      "page"
    );
  });

  it("uses the server session role immediately when provided", () => {
    vi.mocked(AuthHook.useAuth).mockReturnValue({
      jwt: null,
      address: null,
      isConnecting: false,
      isInitializing: true,
      loginWithWallet: vi.fn(),
      logout: vi.fn(),
    });

    render(
      <AdminLayoutShell initialSessionRole="admin">
        <div data-testid="secret-admin-content">Admin Secret</div>
      </AdminLayoutShell>
    );

    expect(screen.getByTestId("admin-layout-shell")).toBeInTheDocument();
    expect(screen.getByTestId("secret-admin-content")).toBeInTheDocument();
  });
});

describe("adminSession helpers", () => {
  it("resolves admin and non-admin roles from JWTs and JSON session cookies", () => {
    const adminJwt = makeToken("admin");
    const userJwt = makeToken("user");

    expect(resolveAdminRoleFromToken(adminJwt)).toBe("admin");
    expect(resolveAdminRoleFromToken(userJwt)).toBe("non-admin");
    expect(resolveAdminRoleFromToken(JSON.stringify({ jwt: adminJwt }))).toBe("admin");
    expect(resolveAdminRoleFromToken(null)).toBeNull();

    const role = getAdminRoleFromCookies((name) =>
      name === "ss_session" ? { value: adminJwt } : undefined
    );
    expect(role).toBe("admin");
  });
});
