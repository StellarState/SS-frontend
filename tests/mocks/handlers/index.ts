import { http, HttpResponse } from "msw";
import { adminHandlers } from "./admin";
import { authHandlers } from "./auth";
import { invoiceHandlers } from "./invoices";
import { portfolioHandlers } from "./portfolio";

export const handlers = [
  ...authHandlers,
  ...invoiceHandlers,
  ...portfolioHandlers,
  ...adminHandlers,
  http.get("*/api/fx/rates", () => {
    return HttpResponse.json({ xlm_usd: 0.12, updated_at: "2026-01-01T00:00:00.000Z" });
  }),
];
