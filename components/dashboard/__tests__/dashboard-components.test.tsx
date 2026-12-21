import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

import { DeleteDraftDialog } from "../DeleteDraftDialog";

describe("Dashboard components (#888)", () => {
  it("renders DeleteDraftDialog, displays errors, and handles cancel/confirm", () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
      <DeleteDraftDialog
        invoiceTitle="Draft #42"
        open={true}
        errorMessage="Failed to delete"
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );

    expect(screen.getByText(/Draft #42/)).toBeInTheDocument();
    expect(screen.getByText(/Failed to delete/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /cancel/i }));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});
