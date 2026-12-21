import { http, HttpResponse } from "msw";
import {
  mockActivityResponse,
  mockPortfolioResponse,
} from "../fixtures/portfolio";

export const portfolioHandlers = [
  http.get("*/api/investor/portfolio", () => {
    return HttpResponse.json(mockPortfolioResponse);
  }),

  http.get("*/api/activity", () => {
    return HttpResponse.json(mockActivityResponse);
  }),

  http.get("*/api/watchlist", () => {
    return HttpResponse.json({ items: [] });
  }),
];
