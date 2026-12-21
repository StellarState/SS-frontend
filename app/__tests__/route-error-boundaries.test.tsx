import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import GlobalError from "../global-error";
import DashboardError from "../(dashboard)/error";
import AdminError from "../admin/error";
import MarketplaceError from "../marketplace/error";
import InvoiceDetailError from "../invoices/[id]/error";
import * as logger from "@/lib/logger";

const mockSetRouteContext = vi.fn();
const mockCaptureException = vi.fn().mockReturnValue("evt-123");

vi.mock("@/src/monitoring/sentry", () => ({
  setRouteContext: (...args: unknown[]) => mockSetRouteContext(...args),
  Sentry: {
    captureException: (...args: unknown[]) => mockCaptureException(...args),
  },
}));

const ROUTE_ERRORS = [
  {
    name: "dashboard",
    routeGroup: "dashboard",
    Component: DashboardError,
    expectedBackHref: "/marketplace",
  },
  {
    name: "admin",
    routeGroup: "admin",
    Component: AdminError,
    expectedBackHref: "/admin",
  },
  {
    name: "marketplace",
    routeGroup: "marketplace",
    Component: MarketplaceError,
    expectedBackHref: "/marketplace",
  },
  {
    name: "invoices",
    routeGroup: "invoices",
    Component: InvoiceDetailError,
    expectedBackHref: "/marketplace",
  },
];

describe("Route-group error boundaries (issue #866)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(logger, "logError").mockImplementation(() => {});
  });

  for (const { name, routeGroup, Component, expectedBackHref } of ROUTE_ERRORS) {
    it(`renders fallback, reports to Sentry with route context, and supports retry for ${name}`, () => {
      const reset = vi.fn();
      const error = Object.assign(new Error(`Boom in ${name}`), { digest: "dig-1" });

      render(<Component error={error} reset={reset} />);

      expect(screen.getByTestId(`error-boundary-${routeGroup}`)).toBeInTheDocument();
      expect(screen.getByRole("alert")).toBeInTheDocument();

      expect(mockSetRouteContext).toHaveBeenCalledWith(routeGroup);
      expect(mockCaptureException).toHaveBeenCalledWith(error, {
        tags: { route_group: routeGroup },
        extra: { digest: "dig-1" },
      });

      const backLink = screen.getByRole("link");
      expect(backLink).toHaveAttribute("href", expectedBackHref);

      fireEvent.click(screen.getByRole("button", { name: "Try again" }));
      expect(reset).toHaveBeenCalledTimes(1);
    });
  }

  it("renders global-error fallback, reports to Sentry, and supports retry", () => {
    const reset = vi.fn();
    const error = Object.assign(new Error("Root layout crash"), { digest: "dig-root" });

    render(<GlobalError error={error} reset={reset} />);

    expect(screen.getByTestId("global-error-boundary")).toBeInTheDocument();
    expect(screen.getByText("Application error")).toBeInTheDocument();
    expect(mockSetRouteContext).toHaveBeenCalledWith("global");
    expect(mockCaptureException).toHaveBeenCalledWith(error, {
      tags: { route_group: "global" },
      extra: { digest: "dig-root" },
    });

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(reset).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("link", { name: "Go to Marketplace" })).toHaveAttribute(
      "href",
      "/marketplace"
    );
  });
});
