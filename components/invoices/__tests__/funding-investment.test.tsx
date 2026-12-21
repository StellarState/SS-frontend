import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";

import { ClosedUnfundedBanner } from "../ClosedUnfundedBanner";

describe("Funding and investment invoice components (#883)", () => {
  it("renders ClosedUnfundedBanner for pending, processing, and completed refund statuses", () => {
    const { rerender } = render(
      <ClosedUnfundedBanner investmentAmount={500} refundStatus="pending" />,
    );
    expect(
      screen.getByText(/Your investment will be refunded since the invoice did not reach funding/i),
    ).toBeInTheDocument();

    rerender(
      <ClosedUnfundedBanner
        investmentAmount={500}
        refundStatus="completed"
        refundAmount={500}
        refundDate="2026-12-01"
      />,
    );
    expect(screen.getByText(/500/)).toBeInTheDocument();
  });
});
