import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ModalDialog, ModalSheet } from "@/components/ui/modal-dialog";
import { SheetTitle } from "@/components/ui/sheet";
import { DeleteDraftDialog } from "@/components/dashboard/DeleteDraftDialog";

/**
 * Keyboard interaction contract for the shared modal shell (issue #844):
 * accessible title, focus trap, Escape to close, focus restored to the
 * trigger, and no dismissal while a submission is in flight.
 */
function Harness({
  preventClose = false,
  onOpenChange,
}: {
  preventClose?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        onClick={() => setOpen(true)}
        data-testid="open-modal"
      >
        Open modal
      </Button>
      <ModalDialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          onOpenChange?.(next);
        }}
        preventClose={preventClose}
        data-testid="test-modal"
      >
        <DialogTitle>Test modal</DialogTitle>
        <DialogDescription>Modal body</DialogDescription>
        <Button data-testid="modal-first">First</Button>
        <Button data-testid="modal-last" onClick={() => setOpen(false)}>
          Close
        </Button>
      </ModalDialog>
    </>
  );
}

describe("ModalDialog (#844)", () => {
  it("opens with an accessible title, traps Tab focus and restores focus on Escape", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    const trigger = screen.getByTestId("open-modal");
    await user.click(trigger);

    const dialog = await screen.findByRole("dialog", { name: "Test modal" });
    expect(dialog).toHaveAttribute("aria-modal", "true");

    // Focus lands inside the dialog and Tab cycles within it.
    const first = screen.getByTestId("modal-first");
    const last = screen.getByTestId("modal-last");
    await waitFor(() =>
      expect(dialog.contains(document.activeElement)).toBe(true)
    );
    last.focus();
    await user.tab();
    expect(first).toHaveFocus();
    await user.tab({ shift: true });
    expect(last).toHaveFocus();

    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("closes on overlay click and restores focus to the trigger", async () => {
    const user = userEvent.setup();
    render(<Harness />);

    const trigger = screen.getByTestId("open-modal");
    await user.click(trigger);
    await screen.findByRole("dialog", { name: "Test modal" });

    const overlay = document.querySelector('[data-slot="dialog-overlay"]');
    expect(overlay).not.toBeNull();
    await user.click(overlay as HTMLElement);

    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("cannot be dismissed while preventClose is set (submission in flight)", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(<Harness preventClose onOpenChange={onOpenChange} />);

    await user.click(screen.getByTestId("open-modal"));
    await screen.findByRole("dialog", { name: "Test modal" });
    onOpenChange.mockClear();

    await user.keyboard("{Escape}");
    const overlay = document.querySelector('[data-slot="dialog-overlay"]');
    await user.click(overlay as HTMLElement);

    expect(screen.getByRole("dialog", { name: "Test modal" })).toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
  });
});

describe("ModalSheet (#844)", () => {
  it("opens as a labelled drawer, closes on Escape and restores focus", async () => {
    const user = userEvent.setup();

    function SheetHarness() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <Button onClick={() => setOpen(true)} data-testid="open-sheet">
            Open drawer
          </Button>
          <ModalSheet
            open={open}
            onOpenChange={setOpen}
            data-testid="test-sheet"
          >
            <SheetTitle>Test drawer</SheetTitle>
            <Button onClick={() => setOpen(false)}>Done</Button>
          </ModalSheet>
        </>
      );
    }

    render(<SheetHarness />);
    const trigger = screen.getByTestId("open-sheet");
    await user.click(trigger);

    const sheet = await screen.findByRole("dialog", { name: "Test drawer" });
    expect(sheet).toHaveAttribute("data-slot", "sheet-content");

    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    );
    await waitFor(() => expect(trigger).toHaveFocus());
  });
});

describe("DeleteDraftDialog on the shared Dialog (#844)", () => {
  function DeleteHarness({ isDeleting = false }: { isDeleting?: boolean }) {
    const [open, setOpen] = useState(false);
    return (
      <>
        <Button onClick={() => setOpen(true)} data-testid="open-delete">
          Delete draft
        </Button>
        <DeleteDraftDialog
          invoiceTitle="Q3 invoice"
          open={open}
          isDeleting={isDeleting}
          onConfirm={() => setOpen(false)}
          onCancel={() => setOpen(false)}
        />
      </>
    );
  }

  it("focuses Cancel on open, closes on Escape and restores focus", async () => {
    const user = userEvent.setup();
    render(<DeleteHarness />);

    const trigger = screen.getByTestId("open-delete");
    await user.click(trigger);

    const dialog = await screen.findByRole("alertdialog", {
      name: "Delete this draft?",
    });
    expect(dialog).toHaveAccessibleDescription(
      /permanently deleted\. This cannot be undone\./
    );
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus()
    );

    await user.keyboard("{Escape}");
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
    );
    await waitFor(() => expect(trigger).toHaveFocus());
  });

  it("cannot be dismissed while deletion is in flight", async () => {
    const user = userEvent.setup();
    render(<DeleteHarness isDeleting />);

    await user.click(screen.getByTestId("open-delete"));
    await screen.findByRole("alertdialog", { name: "Delete this draft?" });

    await user.keyboard("{Escape}");
    const overlay = document.querySelector('[data-slot="dialog-overlay"]');
    await user.click(overlay as HTMLElement);

    expect(
      screen.getByRole("alertdialog", { name: "Delete this draft?" })
    ).toBeInTheDocument();
  });
});
