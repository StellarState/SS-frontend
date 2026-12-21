"use client";

import { useRef } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { ModalDialog } from "@/components/ui/modal-dialog";

interface DeleteDraftDialogProps {
  /** Title of the draft awaiting confirmation. */
  invoiceTitle: string;
  open: boolean;
  isDeleting?: boolean;
  errorMessage?: string | null;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Confirmation step before a draft is deleted.
 *
 * Deletion is irreversible, so the destructive action is never the default:
 * Cancel takes focus on open, and Escape or a backdrop click dismisses.
 */
export function DeleteDraftDialog({
  invoiceTitle,
  open,
  isDeleting = false,
  errorMessage,
  onConfirm,
  onCancel,
}: DeleteDraftDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);

  return (
    <ModalDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onCancel();
      }}
      preventClose={isDeleting}
      role="alertdialog"
      className="sm:max-w-md"
      onOpenAutoFocus={(event) => {
        // Destructive action is never the default: focus Cancel on open.
        event.preventDefault();
        cancelRef.current?.focus();
      }}
    >
      <Card className="w-full max-w-md">
        <CardHeader>
          <DialogTitle className="text-lg font-semibold">
            Delete this draft?
          </DialogTitle>
        </CardHeader>

        <CardContent className="space-y-4">
          <DialogDescription className="text-sm text-muted-foreground">
            &ldquo;{invoiceTitle}&rdquo; will be permanently deleted. This cannot be
            undone.
          </DialogDescription>

          {errorMessage && (
            <p className="text-sm text-red-600" role="alert">
              {errorMessage}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <Button
              ref={cancelRef}
              variant="outline"
              onClick={onCancel}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={onConfirm}
              disabled={isDeleting}
              data-testid="confirm-delete-draft"
            >
              {isDeleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete draft
            </Button>
          </div>
        </CardContent>
      </Card>
    </ModalDialog>
  );
}
