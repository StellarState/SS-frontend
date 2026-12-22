import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import * as logger from "@/lib/logger";
import { Sentry, setRouteContext } from "@/src/monitoring/sentry";

vi.mock("@/src/monitoring/sentry", () => ({
  Sentry: { captureException: vi.fn(() => "") },
  setRouteContext: vi.fn(),
}));

import RootLoading from "../loading";
import AuthLoading from "../(auth)/loading";
import DashboardLoading from "../(dashboard)/loading";
import MarketplaceLoading from "../marketplace/loading";
import InvoicesLoading from "../invoices/loading";
import AdminLoading from "../admin/loading";
import KycLoading from "../kyc/loading";
import IssuerLoading from "../issuer/loading";
import IssuersLoading from "../issuers/loading";
import ProfileLoading from "../profile/loading";

import DashboardError from "../(dashboard)/error";
import MarketplaceError from "../marketplace/error";
import InvoicesError from "../invoices/error";

import InvoiceNotFound from "../invoices/[id]/not-found";
import MarketplaceListingNotFound from "../marketplace/[id]/not-found";
import PoolNotFound from "../marketplace/pools/[id]/not-found";
import IssuerNotFound from "../issuer/[id]/not-found";
import ProfileNotFound from "../profile/[wallet]/not-found";
import TicketNotFound from "../(dashboard)/help/tickets/[id]/not-found";

beforeEach(() => {
  vi.restoreAllMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Route-level loading fallbacks (#798)", () => {
  it.each([
    ["root", RootLoading],
    ["auth", AuthLoading],
    ["dashboard", DashboardLoading],
    ["marketplace", MarketplaceLoading],
    ["invoices", InvoicesLoading],
    ["admin", AdminLoading],
    ["kyc", KycLoading],
    ["issuer", IssuerLoading],
    ["issuers", IssuersLoading],
    ["profile", ProfileLoading],
  ])("renders %s loading skeleton with aria-busy", (_name, Component) => {
    const { container } = render(<Component />);
    const busyEl = container.querySelector('[aria-busy="true"]');
    expect(busyEl).not.toBeNull();
    expect(busyEl).toHaveAttribute("aria-busy", "true");
  });
});

describe("Route-level error boundaries (#798)", () => {
  const err = Object.assign(new Error("Route segment crashed"), {
    digest: "digest-1",
  });

  it.each([
    ["dashboard", DashboardError, "Dashboard unavailable"],
    ["marketplace", MarketplaceError, "Marketplace unavailable"],
    ["invoices", InvoicesError, "Invoice error"],
  ])(
    "reports %s error to logger and Sentry and supports retry",
    (routeGroup, ErrorComponent, heading) => {
      const logSpy = vi.spyOn(logger, "logError").mockImplementation(() => {});
      vi.mocked(Sentry.captureException).mockClear();
      vi.mocked(setRouteContext).mockClear();
      const reset = vi.fn();

      render(<ErrorComponent error={err} reset={reset} />);

      expect(screen.getByText(heading)).toBeInTheDocument();
      expect(logSpy).toHaveBeenCalledWith(
        `Unhandled error in ${routeGroup} route`,
        err
      );
      expect(setRouteContext).toHaveBeenCalledWith(routeGroup);
      expect(Sentry.captureException).toHaveBeenCalledWith(err, {
        tags: { route_group: routeGroup },
        extra: { digest: "digest-1" },
      });

      fireEvent.click(screen.getByRole("button", { name: "Try again" }));
      expect(reset).toHaveBeenCalledTimes(1);
    }
  );
});

describe("Route-level not-found fallbacks (#798)", () => {
  it.each([
    ["invoice", InvoiceNotFound, "Invoice not found"],
    ["marketplace listing", MarketplaceListingNotFound, "Listing not found"],
    ["pool", PoolNotFound, "Pool not found"],
    ["issuer", IssuerNotFound, "Issuer not found"],
    ["profile", ProfileNotFound, "Profile not found"],
    ["ticket", TicketNotFound, "Support ticket not found"],
  ])("renders %s not-found page with navigation", (_name, Component, heading) => {
    render(<Component />);
    expect(screen.getByText(heading)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Go to Marketplace" })
    ).toHaveAttribute("href", "/marketplace");
  });
});
