import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { VoteResultBar } from "../VoteResultBar";

describe("VoteResultBar (#882)", () => {
  it("renders tally percentages and progressbar semantics", () => {
    render(
      <VoteResultBar
        acceptedPrincipal={600}
        rejectedPrincipal={150}
        totalPrincipal={1000}
        supermajorityThreshold={66.67}
      />
    );

    const progress = screen.getByRole("progressbar", { name: /accepted principal percentage/i });
    expect(progress).toHaveAttribute("aria-valuenow", "60");
    expect(screen.getByTestId("vote-bar-accepted")).toHaveAttribute("data-percentage", "60.00");
    expect(screen.getByTestId("vote-bar-rejected")).toHaveAttribute("data-percentage", "15.00");
    expect(screen.getByTestId("vote-bar-not-voted")).toHaveAttribute("data-percentage", "25.00");
    expect(screen.getByTestId("vote-threshold-label")).toHaveTextContent("66.67%");
  });

  it("handles zero total principal safely", () => {
    render(
      <VoteResultBar
        acceptedPrincipal={0}
        rejectedPrincipal={0}
        totalPrincipal={0}
        supermajorityThreshold={75}
      />
    );

    expect(screen.getByTestId("vote-bar-accepted")).toHaveAttribute("data-percentage", "0.00");
  });
});
