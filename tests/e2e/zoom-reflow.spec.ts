import { test, expect } from "@playwright/test";

/**
 * Readable text and reflow checks (#856).
 *
 * 200% browser zoom on a 1280x720 window gives a 640x360 CSS viewport; WCAG
 * 1.4.10 also asks content to reflow at 320 CSS px. At both widths a page must
 * not scroll horizontally, and no visible text may render below 12px.
 */

const PAGES = [
  { name: "home", path: "/" },
  { name: "marketplace", path: "/marketplace" },
  { name: "fees", path: "/fees" },
  { name: "status", path: "/status" },
];

const VIEWPORTS = [
  { name: "200% zoom", width: 640, height: 360 },
  { name: "mobile 320", width: 320, height: 640 },
];

const MIN_FONT_PX = 12;

test.describe("Readable text and reflow (#856)", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/api/**", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ items: [], invoices: [], data: {} }),
      }),
    );
  });

  for (const viewport of VIEWPORTS) {
    for (const target of PAGES) {
      test(`${target.name} reflows at ${viewport.name} with no text under ${MIN_FONT_PX}px`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await page.goto(target.path, { waitUntil: "domcontentloaded" });
        await page.waitForLoadState("networkidle").catch(() => {});

        const overflow = await page.evaluate(() => {
          const root = document.scrollingElement ?? document.documentElement;
          return root.scrollWidth - root.clientWidth;
        });
        expect(overflow, "page scrolls horizontally").toBeLessThanOrEqual(1);

        const tooSmall = await page.evaluate((min) => {
          const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          const offenders: string[] = [];
          for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            const text = node.textContent?.trim();
            const el = node.parentElement;
            if (!text || !el) continue;
            const style = getComputedStyle(el);
            if (style.display === "none" || style.visibility === "hidden") continue;
            if (el.closest(".sr-only, [aria-hidden='true']")) continue;
            const rect = el.getBoundingClientRect();
            if (rect.width === 0 || rect.height === 0) continue;
            if (parseFloat(style.fontSize) < min) {
              offenders.push(`${style.fontSize} "${text.slice(0, 40)}"`);
            }
          }
          return offenders;
        }, MIN_FONT_PX);
        expect(tooSmall, "text below the minimum size").toEqual([]);
      });
    }
  }
});
