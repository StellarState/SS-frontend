import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import AdminPage from "../page";
import { renderWithProviders } from "@/lib/testing";

vi.mock("@/components/admin/AdminInvoiceReview", () => ({
  AdminInvoiceReview: () => <div data-testid="panel-invoices">Invoices</div>,
}));
vi.mock("@/components/admin/AdminSettlements", () => ({
  AdminSettlements: () => <div data-testid="panel-settlements">Settlements</div>,
}));
vi.mock("@/components/admin/AuditLogViewer", () => ({
  AuditLogViewer: () => <div data-testid="panel-audit-log">Audit Log</div>,
}));
vi.mock("@/components/admin/TimelockProposalsPanel", () => ({
  TimelockProposalsPanel: () => <div data-testid="panel-timelock">Timelock</div>,
}));
vi.mock("@/components/admin/TradingControlsPanel", () => ({
  TradingControlsPanel: () => <div data-testid="panel-trading-controls">Trading</div>,
}));

describe("AdminPage", () => {
  it("switches between all admin management tabs", () => {
    renderWithProviders(<AdminPage />);

    expect(screen.getByTestId("panel-invoices")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("settlements-tab"));
    expect(screen.getByTestId("panel-settlements")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("audit-log-tab"));
    expect(screen.getByTestId("panel-audit-log")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("timelock-tab"));
    expect(screen.getByTestId("panel-timelock")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("trading-controls-tab"));
    expect(screen.getByTestId("panel-trading-controls")).toBeInTheDocument();
  });
});
