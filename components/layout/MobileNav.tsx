"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Briefcase, Bell, User, Menu, X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useUnreadCount } from "@/hooks/useNotifications";
import { useStellarWallet } from "@/hooks/useStellarWallet";
import { Button } from "@/components/ui/button";
import { ModalSheet } from "@/components/ui/modal-dialog";
import { SheetTitle } from "@/components/ui/sheet";

const TABS = [
  { href: "/marketplace", id: "marketplace", labelKey: "nav.marketplace", icon: Home },
  { href: "/investor/portfolio", id: "portfolio", labelKey: "nav.portfolio", icon: Briefcase },
  { href: "/investor/notifications", id: "notifications", labelKey: "nav.notifications", icon: Bell },
  { href: "/profile", id: "profile", labelKey: "nav.profile", icon: User },
] as const;

const SECONDARY_LINKS = [
  { href: "/marketplace/resale", labelKey: "nav.secondaryMarket" },
  { href: "/portfolio/cash-flow", labelKey: "nav.cashFlowCalendar" },
  { href: "/watchlist", labelKey: "nav.watchlist" },
  { href: "/transactions", labelKey: "nav.transactions" },
  { href: "/investor/keys", labelKey: "nav.keys" },
  { href: "/kyc", labelKey: "nav.kyc" },
] as const;

export function MobileNav() {
  const { t } = useTranslation();
  const pathname = usePathname();
  const { data: unreadData } = useUnreadCount();
  const { isConnected } = useStellarWallet();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const unreadCount = typeof unreadData === "number" ? unreadData : unreadData?.count ?? 0;

  if (!isConnected) return null;

  return (
    <>
      {/* Hamburger button - visible on mobile only */}
      <Button variant="ghost"
        className="fixed top-3 left-3 z-50 flex h-10 w-10 items-center justify-center rounded-lg border bg-background/95 backdrop-blur md:hidden"
        onClick={() => setDrawerOpen(!drawerOpen)}
        aria-label={t("nav.toggleMenu")}
        aria-expanded={drawerOpen}
        aria-haspopup="dialog"
        data-testid="mobile-menu-toggle"
      >
        {drawerOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
      </Button>

      {/* Slide-in drawer for secondary links */}
      <ModalSheet
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        side="left"
        showCloseButton
        className="w-64 gap-0 border-r p-4 pt-16 md:hidden"
      >
        <SheetTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
          {t("nav.more")}
        </SheetTitle>
        {SECONDARY_LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="block rounded-md px-3 py-2 text-sm text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
            onClick={() => setDrawerOpen(false)}
          >
            {t(link.labelKey)}
          </Link>
        ))}
      </ModalSheet>

      {/* Bottom tab bar */}
      <nav
        aria-label={t("nav.mobileNavigation")}
        className="fixed bottom-0 left-0 right-0 z-50 border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 md:hidden"
        style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        data-testid="mobile-tab-bar"
      >
        <div className="flex items-center justify-around h-14">
          {TABS.map((tab) => {
            const isActive =
              tab.href === "/marketplace"
                ? pathname.startsWith("/marketplace")
                : pathname.startsWith(tab.href);
            const Icon = tab.icon;
            const showBadge = tab.href === "/investor/notifications" && unreadCount > 0;

            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`flex flex-col items-center gap-0.5 px-3 py-1 text-xs transition-colors ${
                  isActive ? "text-primary" : "text-muted-foreground hover:text-foreground"
                }`}
                data-testid={`mobile-tab-${tab.id}`}
              >
                <div className="relative">
                  <Icon className="h-5 w-5" />
                  {showBadge && (
                    <span className="absolute -top-2 -right-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-destructive px-1 text-xs font-bold text-destructive-foreground">
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                  )}
                </div>
                <span>{t(tab.labelKey)}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
