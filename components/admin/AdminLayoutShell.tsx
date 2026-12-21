"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, Lock, ShieldAlert, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuth } from "@/hooks/useAuth";
import { resolveAdminRoleFromToken, type AdminSessionRole } from "@/lib/adminSession";
import { cn } from "@/lib/utils";

export interface AdminNavItem {
  href: string;
  label: string;
}

export const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/invoices", label: "Invoices" },
  { href: "/admin/review", label: "Review Queue" },
  { href: "/admin/users", label: "Users" },
  { href: "/admin/fee-config", label: "Fee Config" },
  { href: "/admin/contracts", label: "Contracts" },
  { href: "/admin/screening", label: "AML Screening" },
  { href: "/admin/disputes", label: "Disputes" },
  { href: "/admin/risk-weights", label: "Risk Weights" },
  { href: "/admin/discount-rates", label: "Discount Rates" },
  { href: "/admin/payouts", label: "Payouts" },
  { href: "/admin/suspicious", label: "Suspicious" },
  { href: "/admin/vaults", label: "Vaults" },
  { href: "/admin/metrics", label: "Metrics" },
  { href: "/admin/revenue", label: "Revenue" },
];

interface AdminLayoutShellProps {
  children: ReactNode;
  initialSessionRole?: AdminSessionRole;
}

function getBreadcrumbItems(pathname: string | null): AdminNavItem[] {
  const normalized = pathname && pathname !== "/" ? pathname.replace(/\/+$/, "") : "/admin";
  if (normalized === "/admin") {
    return [{ href: "/admin", label: "Admin" }];
  }

  const matched = ADMIN_NAV_ITEMS.find((item) => item.href === normalized);
  if (matched) {
    return [
      { href: "/admin", label: "Admin" },
      { href: matched.href, label: matched.label },
    ];
  }

  const segment = normalized.split("/").filter(Boolean).pop() ?? "Section";
  const fallbackLabel = segment
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");

  return [
    { href: "/admin", label: "Admin" },
    { href: normalized, label: fallbackLabel },
  ];
}

export function AdminLayoutShell({
  children,
  initialSessionRole = null,
}: AdminLayoutShellProps) {
  const pathname = usePathname();
  const { jwt, isInitializing, isConnecting, loginWithWallet } = useAuth();

  const clientRole = resolveAdminRoleFromToken(jwt);
  const isAuthLoading =
    initialSessionRole === null && Boolean(isInitializing || isConnecting);

  if (isAuthLoading) {
    return (
      <div
        className="container mx-auto max-w-7xl space-y-6 px-4 py-8"
        role="status"
        aria-busy="true"
        aria-live="polite"
        data-testid="admin-layout-loading"
      >
        <span className="sr-only">Checking admin session</span>
        <Skeleton className="h-10 w-full rounded-md" />
        <Skeleton className="h-5 w-48" />
        <div className="space-y-4">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-48 w-full rounded-lg" />
        </div>
      </div>
    );
  }

  const effectiveRole: AdminSessionRole =
    clientRole !== null ? clientRole : initialSessionRole;

  if (effectiveRole === null) {
    return (
      <main
        className="container mx-auto flex justify-center px-4 py-16"
        data-testid="admin-signed-out"
      >
        <Card className="w-full max-w-md">
          <CardContent className="flex flex-col items-center space-y-4 pt-6 text-center">
            <Lock className="h-12 w-12 text-muted-foreground" aria-hidden="true" />
            <div className="space-y-1">
              <h1 className="text-xl font-bold">Admin Sign-In Required</h1>
              <p className="text-sm text-muted-foreground">
                Connect an authorized admin wallet to access the admin console.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button onClick={() => void loginWithWallet()} data-testid="admin-connect-wallet">
                <Wallet className="mr-2 h-4 w-4" aria-hidden="true" />
                Connect Wallet
              </Button>
              <Button variant="outline" asChild>
                <Link href="/marketplace">Back to Marketplace</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </main>
    );
  }

  if (effectiveRole !== "admin") {
    return (
      <main className="container mx-auto flex justify-center px-4 py-16">
        <Card className="w-full max-w-md" data-testid="unauthorized-card" role="alert">
          <CardContent className="flex flex-col items-center space-y-4 pt-6 text-center">
            <ShieldAlert className="h-12 w-12 text-destructive" aria-hidden="true" />
            <div className="space-y-1">
              <h1 className="text-xl font-bold">Access Denied</h1>
              <p className="text-sm text-muted-foreground">
                You must be signed in with an admin role to access this section.
              </p>
            </div>
            <Button variant="outline" asChild>
              <Link href="/marketplace">Back to Marketplace</Link>
            </Button>
          </CardContent>
        </Card>
      </main>
    );
  }

  const breadcrumbs = getBreadcrumbItems(pathname);

  return (
    <div className="min-h-[60vh]" data-testid="admin-layout-shell">
      <div className="border-b bg-muted/30">
        <div className="container mx-auto max-w-7xl px-4 py-3 space-y-2">
          <nav
            aria-label="Breadcrumb"
            data-testid="admin-breadcrumbs"
            className="flex items-center gap-1.5 text-xs text-muted-foreground"
          >
            {breadcrumbs.map((crumb, index) => {
              const isLast = index === breadcrumbs.length - 1;
              return (
                <span key={crumb.href} className="flex items-center gap-1.5">
                  {index > 0 && <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />}
                  {isLast ? (
                    <span className="font-medium text-foreground" aria-current="page">
                      {crumb.label}
                    </span>
                  ) : (
                    <Link href={crumb.href} className="hover:text-foreground hover:underline">
                      {crumb.label}
                    </Link>
                  )}
                </span>
              );
            })}
          </nav>

          <nav
            aria-label="Admin navigation"
            data-testid="admin-navigation"
            className="flex flex-wrap items-center gap-1.5"
          >
            {ADMIN_NAV_ITEMS.map((item) => {
              const isActive =
                item.href === "/admin"
                  ? pathname === "/admin"
                  : pathname?.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
                    isActive
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
      </div>

      {children}
    </div>
  );
}
