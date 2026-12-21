import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { AccreditationTierBadge } from "../AccreditationTierBadge";

describe("AccreditationTierBadge (#889)", () => {
  it("renders unaccredited, accredited, and qualified tiers", () => {
    const { rerender } = render(<AccreditationTierBadge tier="unaccredited" />);
    expect(screen.getByTestId("accreditation-badge-unaccredited")).toHaveTextContent(
      "Unaccredited"
    );

    rerender(<AccreditationTierBadge tier="accredited" size="sm" />);
    expect(screen.getByTestId("accreditation-badge-accredited")).toHaveTextContent(
      "Accredited Investor"
    );

    rerender(<AccreditationTierBadge tier="qualified" />);
    expect(screen.getByTestId("accreditation-badge-qualified")).toHaveTextContent(
      "Qualified Investor"
    );
  });
});
