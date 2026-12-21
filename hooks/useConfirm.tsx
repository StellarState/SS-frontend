"use client";

/**
 * Accessible confirmation dialog (#846), replacing window.confirm/alert.
 *
 * Wrap the app in <ConfirmProvider> (done in components/providers.tsx) and
 * call `const confirm = useConfirm()`; `await confirm({...})` resolves true
 * only when the user explicitly confirms. Cancel is the default focus, so
 * pressing Enter/Space on open never triggers a destructive action, and
 * Escape / closing the dialog resolves false.
 */

import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export interface ConfirmOptions {
  title: string;
  /** States the consequence of confirming. */
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Irreversible actions get destructive styling. */
  destructive?: boolean;
}

type ConfirmFn = (options: ConfirmOptions) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const [options, setOptions] = useState<ConfirmOptions | null>(null);
  const resolveRef = useRef<((value: boolean) => void) | null>(null);

  const confirm = useCallback<ConfirmFn>((next) => {
    // A second request supersedes a pending one, resolving it as cancelled.
    resolveRef.current?.(false);
    setOptions(next);
    return new Promise<boolean>((resolve) => {
      resolveRef.current = resolve;
    });
  }, []);

  const settle = useCallback((value: boolean) => {
    resolveRef.current?.(value);
    resolveRef.current = null;
    setOptions(null);
  }, []);

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      <Dialog
        open={options !== null}
        onOpenChange={(open) => {
          if (!open) settle(false);
        }}
      >
        <DialogContent data-testid="confirm-dialog">
          <DialogHeader>
            <DialogTitle>{options?.title}</DialogTitle>
            {options?.description ? (
              <DialogDescription>{options.description}</DialogDescription>
            ) : null}
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              autoFocus
              data-testid="confirm-cancel"
              onClick={() => settle(false)}
            >
              {options?.cancelLabel ?? t("confirm.cancel", "Cancel")}
            </Button>
            <Button
              type="button"
              variant={options?.destructive ? "destructive" : "default"}
              data-testid="confirm-accept"
              onClick={() => settle(true)}
            >
              {options?.confirmLabel ?? t("confirm.confirm", "Confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ConfirmContext.Provider>
  );
}

export function useConfirm(): ConfirmFn {
  const confirm = useContext(ConfirmContext);
  if (!confirm) {
    throw new Error("useConfirm must be used within <ConfirmProvider>");
  }
  return confirm;
}
