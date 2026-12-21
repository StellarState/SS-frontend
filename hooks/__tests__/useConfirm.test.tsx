import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ConfirmProvider, useConfirm } from "@/hooks/useConfirm";
import "@/src/i18n";

function Harness({ onResult }: { onResult: (value: boolean) => void }) {
  const confirm = useConfirm();
  return (
    <button
      type="button"
      onClick={async () =>
        onResult(
          await confirm({
            title: "Delete this?",
            description: "It will be permanently deleted.",
            confirmLabel: "Delete",
            destructive: true,
          })
        )
      }
    >
      Ask
    </button>
  );
}

describe("useConfirm (#846)", () => {
  it("resolves true on confirm, with destructive styling and cancel focused", async () => {
    const onResult = vi.fn();
    render(
      <ConfirmProvider>
        <Harness onResult={onResult} />
      </ConfirmProvider>
    );
    fireEvent.click(screen.getByText("Ask"));
    const accept = await screen.findByTestId("confirm-accept");
    expect(screen.getByText("It will be permanently deleted.")).toBeInTheDocument();
    expect(accept).toHaveAttribute("data-variant", "destructive");
    // Cancel is the default focus so Enter cannot trigger the destructive action.
    await waitFor(() => expect(screen.getByTestId("confirm-cancel")).toHaveFocus());
    fireEvent.click(accept);
    await waitFor(() => expect(onResult).toHaveBeenCalledWith(true));
  });

  it("resolves false on cancel and on Escape", async () => {
    const onResult = vi.fn();
    render(
      <ConfirmProvider>
        <Harness onResult={onResult} />
      </ConfirmProvider>
    );
    fireEvent.click(screen.getByText("Ask"));
    fireEvent.click(await screen.findByTestId("confirm-cancel"));
    await waitFor(() => expect(onResult).toHaveBeenCalledWith(false));

    fireEvent.click(screen.getByText("Ask"));
    await screen.findByTestId("confirm-dialog");
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(onResult).toHaveBeenCalledTimes(2));
    expect(onResult).toHaveBeenLastCalledWith(false);
  });
});
