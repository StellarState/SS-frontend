import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import { PrintButton } from "../PrintButton";

describe("Creation and document invoice components (#884)", () => {
  it("renders PrintButton with accessible label and triggers window.print on click", () => {
    const printSpy = vi.spyOn(window, "print").mockImplementation(() => {});
    render(<PrintButton label="Print invoice" />);

    const btn = screen.getByTestId("print-button");
    expect(btn).toHaveAttribute("aria-label", "Print this page");
    expect(btn).toHaveTextContent("Print invoice");

    fireEvent.click(btn);
    expect(printSpy).toHaveBeenCalledTimes(1);
    printSpy.mockRestore();
  });
});
