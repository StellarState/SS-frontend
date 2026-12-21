import React from "react";
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import DashboardLoading from "../(dashboard)/loading";
import AdminLoading from "../admin/loading";
import MarketplaceLoading from "../marketplace/loading";
import InvoiceDetailLoading from "../invoices/[id]/loading";
import AuthLoading from "../(auth)/loading";
import IssuerLoading from "../issuer/loading";
import KycLoading from "../kyc/loading";

const ROUTE_LOADERS = [
  { name: "dashboard", Component: DashboardLoading, expectedLabel: "Loading dashboard" },
  { name: "admin", Component: AdminLoading, expectedLabel: "Loading admin console" },
  { name: "marketplace", Component: MarketplaceLoading, expectedLabel: "Loading marketplace" },
  { name: "invoice-detail", Component: InvoiceDetailLoading, expectedLabel: "Loading invoice details" },
  { name: "auth", Component: AuthLoading, expectedLabel: "Loading authentication" },
  { name: "issuer", Component: IssuerLoading, expectedLabel: "Loading issuer portal" },
  { name: "kyc", Component: KycLoading, expectedLabel: "Loading verification status" },
];

describe("Route-level loading states (issue #865)", () => {
  for (const { name, Component, expectedLabel } of ROUTE_LOADERS) {
    it(`renders an accessible skeleton loading state for ${name}`, () => {
      const { container } = render(<Component />);

      const status = screen.getByRole("status", { name: expectedLabel });
      expect(status).toHaveAttribute("aria-busy", "true");
      expect(status).toHaveAttribute("aria-live", "polite");
      expect(screen.getByText(expectedLabel)).toHaveClass("sr-only");
      expect(container.querySelectorAll(".animate-pulse").length).toBeGreaterThan(0);
    });
  }
});
