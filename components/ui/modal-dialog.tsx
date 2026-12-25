"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Sheet, SheetContent } from "@/components/ui/sheet";

/**
 * Shared shell for the app's modals and drawers (issue #844).
 *
 * Every modal used to hand-roll a `fixed inset-0` overlay, so none of them
 * trapped focus, closed on Escape, or restored focus to the trigger. These
 * wrappers rebuild them on the shared Radix Dialog/Sheet primitives, which
 * provide the focus trap, Escape handling, scroll lock and aria-modal
 * semantics, and add the two behaviours the primitives do not cover for
 * controlled (trigger-less) modals:
 *
 * - `preventClose` keeps the modal open while a submission is in flight:
 *   Escape, overlay clicks and any other close request are ignored.
 * - Focus is restored to the element that was focused when the modal
 *   opened. Radix only restores focus to a `DialogTrigger`, but most of
 *   these modals are opened by a parent component, so the previously
 *   focused element is captured here instead.
 *
 * Callers keep their existing panel markup (Card, headings, actions) as
 * children and render the heading with `DialogTitle`/`SheetTitle` so the
 * dialog has an accessible name. The content is rendered without the
 * primitive's own panel chrome by default because the children already
 * provide it; pass `className` to size it (e.g. `sm:max-w-md`).
 */

interface ModalShellProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** While true, close requests (Escape, overlay click) are ignored. */
  preventClose?: boolean;
  showCloseButton?: boolean;
  className?: string;
  children: React.ReactNode;
}

type DialogContentProps = React.ComponentProps<typeof DialogContent>;
type SheetContentProps = React.ComponentProps<typeof SheetContent>;

function usePreviouslyFocused(open: boolean) {
  const previouslyFocused = React.useRef<HTMLElement | null>(null);

  // Layout effect: runs before Radix moves focus into the dialog (its
  // autofocus happens in a passive effect), so this still sees the trigger.
  React.useLayoutEffect(() => {
    if (!open) return;
    const active = document.activeElement;
    previouslyFocused.current =
      active instanceof HTMLElement && active !== document.body ? active : null;
  }, [open ]);

  return previouslyFocused;
}

function useModalShell({
  open,
  onOpenChange,
  preventClose = false,
  onCloseAutoFocus,
  onEscapeKeyDown,
  onPointerDownOutside,
  onInteractOutside,
}: Pick<ModalShellProps, "open" | "onOpenChange" | "preventClose"> &
  Pick<
    DialogContentProps,
    | "onCloseAutoFocus"
    | "onEscapeKeyDown"
    | "onPointerDownOutside"
    | "onInteractOutside"
  >) {
  const previouslyFocused = usePreviouslyFocused(open);

  const handleOpenChange = React.useCallback(
    (next: boolean) => {
      if (!next && preventClose) return;
      onOpenChange(next);
    },
    [onOpenChange, preventClose]
  );

  const guardClose = React.useCallback(
    <E extends { preventDefault: () => void }>(
      handler: ((event: E) => void) | undefined
    ) =>
      (event: E) => {
        if (preventClose) event.preventDefault();
        handler?.(event);
      },
    [preventClose]
  );

  const handleCloseAutoFocus = React.useCallback(
    (event: Event) => {
      onCloseAutoFocus?.(event);
      if (event.defaultPrevented) return;
      const target = previouslyFocused.current;
      if (target?.isConnected) {
        event.preventDefault();
        target.focus();
      }
    },
    [onCloseAutoFocus, previouslyFocused]
  );

  return {
    handleOpenChange,
    contentProps: {
      onCloseAutoFocus: handleCloseAutoFocus,
      onEscapeKeyDown: guardClose(onEscapeKeyDown),
      onPointerDownOutside: guardClose(onPointerDownOutside),
      onInteractOutside: guardClose(onInteractOutside),
    },
  };
}

export function ModalDialog({
  open,
  onOpenChange,
  preventClose,
  showCloseButton = false,
  className,
  children,
  onCloseAutoFocus,
  onEscapeKeyDown,
  onPointerDownOutside,
  onInteractOutside,
  ...contentProps
}: ModalShellProps &
  Omit<
    DialogContentProps,
    "children" | "className" | "showCloseButton"
  >) {
  const { handleOpenChange, contentProps: shellProps } = useModalShell({
    open,
    onOpenChange,
    preventClose,
    onCloseAutoFocus,
    onEscapeKeyDown,
    onPointerDownOutside,
    onInteractOutside,
  });

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent
        showCloseButton={showCloseButton}
        className={cn(
          "max-h-[calc(100dvh-2rem)] overflow-y-auto border-0 bg-transparent p-0 shadow-none",
          className
        )}
        {...shellProps}
        {...contentProps}
      >
        {children}
      </DialogContent>
    </Dialog>
  );
}

export function ModalSheet({
  open,
  onOpenChange,
  preventClose,
  showCloseButton = false,
  className,
  children,
  side = "right",
  onCloseAutoFocus,
  onEscapeKeyDown,
  onPointerDownOutside,
  onInteractOutside,
  ...contentProps
}: ModalShellProps &
  Omit<SheetContentProps, "children" | "className" | "showCloseButton">) {
  const { handleOpenChange, contentProps: shellProps } = useModalShell({
    open,
    onOpenChange,
    preventClose,
    onCloseAutoFocus,
    onEscapeKeyDown,
    onPointerDownOutside,
    onInteractOutside,
  });

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent
        side={side}
        showCloseButton={showCloseButton}
        className={className}
        {...shellProps}
        {...contentProps}
      >
        {children}
      </SheetContent>
    </Sheet>
  );
}
