import type { Page } from "@playwright/test";
import type { RequestHandler } from "msw";
import { handlers as defaultHandlers } from "./handlers";

/**
 * Wire the shared MSW request handlers into a Playwright `Page` via
 * `page.route`. Custom handlers passed here take precedence over the defaults
 * so individual specs can override specific endpoints without duplicating the
 * full mock API.
 */
export async function installMswPlaywright(
  page: Page,
  customHandlers: RequestHandler[] = [],
): Promise<void> {
  const activeHandlers = [...customHandlers, ...defaultHandlers];

  await page.route("**/api/**", async (route) => {
    const req = route.request();
    const postData = req.postDataBuffer();
    const request = new Request(req.url(), {
      method: req.method(),
      headers: req.headers(),
      body: postData ? new Uint8Array(postData) : undefined,
    });

    for (const handler of activeHandlers) {
      const result = await handler.run({ request });
      if (result?.response) {
        const responseHeaders: Record<string, string> = {};
        result.response.headers.forEach((value, key) => {
          responseHeaders[key] = value;
        });
        const body = Buffer.from(await result.response.arrayBuffer());
        await route.fulfill({
          status: result.response.status,
          headers: responseHeaders,
          body,
        });
        return;
      }
    }

    await route.continue();
  });
}
