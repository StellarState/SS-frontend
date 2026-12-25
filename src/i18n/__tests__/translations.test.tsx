import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { I18nextProvider } from "react-i18next";
import i18n from "@/src/i18n";
import en from "@/src/locales/en/common.json";
import es from "@/src/locales/es/common.json";
import fr from "@/src/locales/fr/common.json";
import { Footer } from "@/components/layout/Footer";

function flattenKeys(obj: Record<string, unknown>, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([key, value]) => {
    const full = prefix ? `${prefix}.${key}` : key;
    return value && typeof value === "object"
      ? flattenKeys(value as Record<string, unknown>, full)
      : [full];
  });
}

describe("translation catalogs (#842)", () => {
  afterEach(async () => {
    cleanup();
    await i18n.changeLanguage("en");
  });

  it("en, es and fr share the same keys", () => {
    const base = flattenKeys(en).sort();
    expect(flattenKeys(es).sort()).toEqual(base);
    expect(flattenKeys(fr).sort()).toEqual(base);
  });

  it("core flow keys are translated in all three languages", () => {
    for (const key of [
      "nav.marketplace",
      "nav.connectWallet",
      "footer.tagline",
      "invoice.financials",
      "invoice.daysRemaining_one",
      "marketplace.invoiceMarketplace",
      "investment.invest",
      "errors.network",
    ] as const) {
      expect(i18n.t(key, { lng: "es", count: 2 })).not.toBe(
        i18n.t(key, { lng: "en", count: 2 })
      );
      expect(i18n.t(key, { lng: "fr", count: 2 })).not.toBe(
        i18n.t(key, { lng: "en", count: 2 })
      );
    }
  });

  it("supports plural forms and interpolation", () => {
    expect(i18n.t("invoice.daysRemaining", { count: 1, lng: "en" })).toBe(
      "1 day remaining"
    );
    expect(i18n.t("invoice.daysRemaining", { count: 3, lng: "en" })).toBe(
      "3 days remaining"
    );
    expect(i18n.t("invoice.daysRemaining", { count: 1, lng: "es" })).toBe(
      "1 día restante"
    );
    expect(i18n.t("invoice.daysRemaining", { count: 3, lng: "es" })).toBe(
      "3 días restantes"
    );
    expect(i18n.t("drafts.resumeDraft", { title: "Facture A", lng: "en" })).toBe(
      "Resume draft: Facture A"
    );
    expect(i18n.t("marketplace.loadMore", { count: 25, lng: "fr" })).toBe(
      "Charger 25 de plus"
    );
  });

  it("renders navigation chrome in the selected language", async () => {
    await i18n.changeLanguage("es");
    render(
      <I18nextProvider i18n={i18n}>
        <Footer />
      </I18nextProvider>
    );
    expect(screen.getByText("Acerca de")).toBeInTheDocument();
    expect(screen.queryByText("About")).not.toBeInTheDocument();
  });
});
