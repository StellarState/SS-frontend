"use client";

import Link from "next/link";
import { useTranslation } from "react-i18next";

/**
 * Site footer (#450).
 *
 * Carries the links that must be reachable from every page — most importantly
 * the public fee schedule, which investors are expected to be able to reach
 * from anywhere rather than only from the flow where a fee is charged.
 */
export function Footer() {
  const { t } = useTranslation();

  return (
    <footer
      className="border-t bg-muted/30"
      data-testid="site-footer"
      aria-label={t("footer.siteFooter")}
    >
      <div className="container mx-auto px-4 py-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <p className="font-semibold">StellarState</p>
            <p className="text-sm text-muted-foreground">{t("footer.tagline")}</p>
          </div>

          <nav aria-label={t("footer.footerNavigation")}>
            <ul className="grid grid-cols-2 gap-x-10 gap-y-2 text-sm sm:grid-cols-3">
              <li>
                <Link
                  href="/marketplace"
                  className="text-muted-foreground transition-colors hover:text-foreground"
                >
                  {t("footer.marketplace")}
                </Link>
              </li>
              <li>
                {/* #450 — the fee schedule is public and must be reachable
                    from the footer on every page. */}
                <Link
                  href="/fees"
                  className="text-muted-foreground transition-colors hover:text-foreground"
                  data-testid="footer-fees-link"
                >
                  {t("footer.feeSchedule")}
                </Link>
              </li>
              <li>
                <Link
                  href="/help"
                  className="text-muted-foreground transition-colors hover:text-foreground"
                >
                  {t("footer.help")}
                </Link>
              </li>
              <li>
                <Link
                  href="/marketplace/resale"
                  className="text-muted-foreground transition-colors hover:text-foreground"
                >
                  {t("footer.secondaryMarket")}
                </Link>
              </li>
              <li>
                <Link
                  href="/about"
                  className="text-muted-foreground transition-colors hover:text-foreground"
                  data-testid="footer-about-link"
                >
                  {t("footer.about")}
                </Link>
              </li>
              <li>
                <Link
                  href="/trust"
                  className="text-muted-foreground transition-colors hover:text-foreground"
                  data-testid="footer-trust-link"
                >
                  {t("footer.trust")}
                </Link>
              </li>
              <li>
                <Link
                  href="/terms"
                  className="text-muted-foreground transition-colors hover:text-foreground"
                  data-testid="footer-terms-link"
                >
                  {t("footer.terms")}
                </Link>
              </li>
              <li>
                <Link
                  href="/privacy"
                  className="text-muted-foreground transition-colors hover:text-foreground"
                  data-testid="footer-privacy-link"
                >
                  {t("footer.privacy")}
                </Link>
              </li>
              <li>
                <Link
                  href="/status"
                  className="text-muted-foreground transition-colors hover:text-foreground"
                  data-testid="footer-status-link"
                >
                  {t("footer.status")}
                </Link>
              </li>
            </ul>
          </nav>
        </div>

        <p className="mt-6 text-xs text-muted-foreground">
          {t("footer.noteBefore")}{" "}
          <Link href="/fees" className="underline underline-offset-2">
            {t("footer.noteLink")}
          </Link>{" "}
          {t("footer.noteAfter")}
        </p>
      </div>
    </footer>
  );
}
