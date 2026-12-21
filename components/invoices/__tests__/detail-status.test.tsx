import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";

import { InvoiceMaturityCountdown } from "../InvoiceMaturityCountdown";

describe("Detail page and status invoice components (#885)", () => {
  it("returns null when maturityDate is missing", () => {
    const { container } = render(<InvoiceMaturityCountdown maturityDate={null} />);
    expect(container.firstChild).toBeNull();
  });

  it("renders maturity countdown card when maturityDate is provided", () => {
    const future = new Date(Date.now() + 5 * 86_400_000).toISOString();
    const { container } = render(
      <InvoiceMaturityCountdown maturityDate={future} maturityAmount={1000} />,
    );
    expect(container.firstChild).not.toBeNull();
  });
});
