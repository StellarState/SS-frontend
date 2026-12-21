"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StatusChip } from "@/components/ui/StatusChip";
import { useDestinations } from "@/hooks/useDestinations";
import { needsMemoWarning, type Destination } from "@/lib/destinations";
import { truncateAddress } from "@/lib/stellar";
import { AddDestinationModal } from "./AddDestinationModal";
import { DestinationPicker } from "./DestinationPicker";

function formatLastChanged(iso: string): string {
  const time = new Date(iso).getTime();
  if (!Number.isFinite(time) || time === 0) return "unknown";
  return new Date(iso).toLocaleString();
}

/** #649, #827: saved destinations list, confirmation gate and withdrawal picker. */
export function PayoutDestinationsPanel() {
  const {
    destinations,
    pendingMigration,
    syncError,
    addDestination,
    editDestination,
    removeDestination,
    confirmDestination,
    migrateLocalEntries,
    dismissMigration,
  } = useDestinations();
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<
    | { kind: "add"; input: Parameters<typeof addDestination>[0] }
    | { kind: "edit"; id: string; patch: Partial<Destination> }
    | { kind: "delete"; id: string }
    | { kind: "confirm"; id: string }
    | null
  >(null);
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  async function runConfirmed(action: NonNullable<typeof pendingAction>, confirmation: string) {
    try {
      if (action.kind === "add") await addDestination(action.input, confirmation);
      else if (action.kind === "edit") await editDestination(action.id, action.patch, confirmation);
      else if (action.kind === "delete") await removeDestination(action.id, confirmation);
      else await confirmDestination(action.id, confirmation);
      setPendingAction(null);
      setConfirmingId(null);
      setCode("");
      setCodeError(null);
    } catch {
      setCodeError("That confirmation code was rejected. Check it and try again.");
    }
  }

  function handleConfirm(event: React.FormEvent, id: string) {
    event.preventDefault();
    const trimmed = code.trim();
    if (!trimmed) {
      setCodeError("Enter the code from your wallet or authenticator app.");
      return;
    }
    void runConfirmed(pendingAction ?? { kind: "confirm", id }, trimmed);
  }

  function requestAdd(input: Parameters<typeof addDestination>[0]) {
    setPendingAction({ kind: "add", input });
    setConfirmingId("new");
    setCode("");
    setCodeError(null);
  }

  function requestDelete(id: string) {
    setPendingAction({ kind: "delete", id });
    setConfirmingId(id);
    setCode("");
    setCodeError(null);
  }

  return (
    <section className="space-y-5 rounded-lg border p-4" data-testid="payout-destinations">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">Payout destinations</h2>
          <p className="text-sm text-muted-foreground">
            Destinations are stored on your account. Every change needs a wallet signature or
            second-factor code.
          </p>
        </div>
        <AddDestinationModal onAdd={requestAdd} />
      </div>

      {syncError && (
        <p role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900" data-testid="destinations-sync-error">
          {syncError}
        </p>
      )}

      {pendingMigration && pendingMigration.length > 0 && (
        <div
          className="space-y-2 rounded-md border p-3"
          data-testid="destination-migration"
        >
          <p className="text-sm">
            We found {pendingMigration.length} destination{pendingMigration.length === 1 ? "" : "s"} saved
            on this device. Review and import them to your account, or discard them.
          </p>
          <ul className="space-y-1 text-xs text-muted-foreground">
            {pendingMigration.map((destination) => (
              <li key={destination.id}>
                {destination.label} — {truncateAddress(destination.address)}
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            <Button
              type="button"
              size="sm"
              data-testid="migrate-destinations"
              onClick={() => void migrateLocalEntries()}
            >
              Import to account
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              data-testid="dismiss-migration"
              onClick={dismissMigration}
            >
              Discard local copies
            </Button>
          </div>
        </div>
      )}

      {destinations.length === 0 ? (
        <p className="text-sm text-muted-foreground" data-testid="no-saved-destinations">
          No saved destinations yet. Add one to speed up withdrawals.
        </p>
      ) : (
        <ul className="space-y-2" data-testid="destination-list">
          {destinations.map((destination) => (
            <li
              key={destination.id}
              data-testid={`destination-${destination.id}`}
              className="space-y-2 rounded-md border p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-sm">
                  <p className="font-medium">{destination.label}</p>
                  <p className="font-mono text-xs text-muted-foreground">
                    {truncateAddress(destination.address)}
                  </p>
                  <p className="text-xs text-muted-foreground" data-testid={`last-changed-${destination.id}`}>
                    Last changed: {formatLastChanged(destination.updatedAt)}
                  </p>
                  {needsMemoWarning(destination) && (
                    <p role="note" className="text-xs text-amber-800">
                      Memo required, none provided
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <StatusChip
                    variant={destination.confirmed ? "success" : "warning"}
                    label={destination.confirmed ? "Confirmed" : "Needs confirmation"}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => requestDelete(destination.id)}
                    data-testid={`delete-${destination.id}`}
                    aria-label={`Delete ${destination.label}`}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>

              {!destination.confirmed && confirmingId !== destination.id && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setPendingAction({ kind: "confirm", id: destination.id });
                    setConfirmingId(destination.id);
                  }}
                  data-testid={`start-confirm-${destination.id}`}
                >
                  Confirm via email / 2FA
                </Button>
              )}

              {confirmingId === destination.id && (
                <form
                  onSubmit={(event) => handleConfirm(event, destination.id)}
                  className="flex flex-wrap items-center gap-2"
                  data-testid={`confirm-form-${destination.id}`}
                >
                  <Input
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="6-digit code"
                    value={code}
                    onChange={(event) => setCode(event.target.value)}
                    aria-label="Confirmation code"
                    data-testid="confirmation-code"
                  />
                  <Button type="submit" size="sm" data-testid="submit-confirmation">
                    {pendingAction?.kind === "delete" ? "Confirm deletion" : "Confirm destination"}
                  </Button>
                  {codeError && <p className="text-xs text-red-700">{codeError}</p>}
                </form>
              )}
            </li>
          ))}
        </ul>
      )}

      {confirmingId === "new" && (
        <form
          onSubmit={(event) => handleConfirm(event, "new")}
          className="flex flex-wrap items-center gap-2"
          data-testid="confirm-form-new"
        >
          <p className="w-full text-sm text-muted-foreground">
            Enter the 6-digit code from your email or authenticator app to save this destination.
          </p>
          <Input
            inputMode="numeric"
            maxLength={6}
            placeholder="6-digit code"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            aria-label="Confirmation code"
            data-testid="confirmation-code"
          />
          <Button type="submit" size="sm" data-testid="submit-confirmation">
            Confirm and save
          </Button>
          {codeError && <p className="text-xs text-red-700">{codeError}</p>}
        </form>
      )}

      <DestinationPicker
        destinations={destinations}
        selectedId={selectedId}
        onSelect={(destination: Destination) => setSelectedId(destination.id)}
        onUseNew={() => setSelectedId(null)}
        onConfirm={setConfirmingId}
      />
    </section>
  );
}
