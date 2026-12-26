import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { CategoryTabs } from "../CategoryTabs";
import { INVOICE_CATEGORIES } from "@/lib/api/types";

describe("CategoryTabs (#886)", () => {
  it("renders tablist, active state, and calls onChange on click and arrow key", () => {
    const onChange = vi.fn();
    const first = INVOICE_CATEGORIES[0];
    const second = INVOICE_CATEGORIES[1];

    render(
      <CategoryTabs
        value={first}
        onChange={onChange}
        counts={{ [first]: 4 }}
      />
    );

    const tablist = screen.getByRole("tablist", { name: /invoice categories/i });
    expect(tablist).toBeInTheDocument();
    expect(screen.getByTestId(`category-tab-${first}`)).toHaveAttribute("aria-selected", "true");

    fireEvent.click(screen.getByTestId(`category-tab-${second}`));
    expect(onChange).toHaveBeenCalledWith(second);

    fireEvent.keyDown(tablist, { key: "ArrowRight" });
    expect(onChange).toHaveBeenCalledTimes(2);
  });
});
