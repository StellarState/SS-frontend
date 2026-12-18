"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { COLLATERAL_QUERY_KEY, type CollateralHealth } from "@/hooks/useCollateralHealth";
import { canWithdrawCollateral, collateralRatio } from "@/lib/collateralHealth";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "/api";

async function postWithdrawal(invoiceId: string, amount: number): Promise<void> {
  const response = await fetch(`${API_BASE}/invoices/${encodeURIComponent(invoiceId)}/collateral/withdraw`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ amount }),
  });
  if (!response.ok) throw new Error("Collateral withdrawal was rejected");
}

export function CollateralWithdrawalModal({
  invoiceId,
  health,
  open,
  onOpenChange,
}: {
  invoiceId: string;
  health: CollateralHealth;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [amount, setAmount] = useState("");
  const queryClient = useQueryClient();
  const withdrawalAmount = Number(amount);
  const permitted = canWithdrawCollateral(health, withdrawalAmount);
  const resultingRatio = collateralRatio({ ...health, posted: health.posted - withdrawalAmount });
  const mutation = useMutation({
    mutationFn: () => postWithdrawal(invoiceId, withdrawalAmount),
    onSuccess: () => {
      toast.success("Collateral withdrawal submitted");
      queryClient.invalidateQueries({ queryKey: COLLATERAL_QUERY_KEY(invoiceId) });
      setAmount("");
      onOpenChange(false);
    },
    onError: (error: Error) => toast.error(error.message || "Collateral withdrawal failed"),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader><DialogTitle>Withdraw collateral</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            The position must remain at or above its minimum collateral ratio of {health.minimum_withdrawal_ratio == null ? "unavailable" : `${(health.minimum_withdrawal_ratio * 100).toFixed(0)}%`}.
          </p>
          <div className="space-y-2">
            <Label htmlFor="collateral-withdraw-amount">Withdrawal amount (XLM)</Label>
            <Input id="collateral-withdraw-amount" type="number" min="0.0000001" step="0.0000001" value={amount} onChange={(event) => setAmount(event.target.value)} aria-invalid={Boolean(amount) && !permitted} data-testid="collateral-withdraw-amount" />
          </div>
          {amount && Number.isFinite(withdrawalAmount) && withdrawalAmount > 0 && (
            <p className={`text-sm ${permitted ? "text-muted-foreground" : "text-destructive"}`} data-testid="withdrawal-health-preview">
              Resulting ratio: {resultingRatio === null ? "unavailable" : `${(resultingRatio * 100).toFixed(1)}%`}
              {!permitted && " · This withdrawal would breach the minimum collateral ratio."}
            </p>
          )}
          {health.minimum_withdrawal_ratio == null && <p role="alert" className="text-xs text-destructive">The server has not supplied a minimum threshold. Withdrawals are blocked.</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="button" variant="destructive" disabled={!permitted || mutation.isPending} onClick={() => mutation.mutate()} data-testid="confirm-collateral-withdrawal">{mutation.isPending ? "Submitting…" : "Confirm withdrawal"}</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
