import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { GovernanceDelegationModal } from "../GovernanceDelegationModal";
import { GovernanceDelegationList } from "../GovernanceDelegationList";
import type { GovernanceDelegation } from "@/lib/governanceDelegation";

const ADDR_ME = "GCKX6ZIFGPDAUBC7S67YP2AQQVXN2EPHSZ7JAAPIKVWZHWLP6Y2XULT2";
const ADDR_DELEGATE = "GDS63336SMAQPGXTGEYM4DIG7Q6UGS67ZAWFSBBS3WQZA2IUU5D4HYTK";
const ADDR_OTHER = "GCCPEBN6CZQD6UO3YIKQ5YNZTDNBWOSP6NRTAY6ZAM54MKZEEU2EVKWE";

const SERVER_DELEGATION: GovernanceDelegation = {
  id: "del-server-1",
  keyId: "k-1",
  delegatorAddress: ADDR_ME,
  delegateAddress: ADDR_DELEGATE,
  scope: "all",
  votingWeight: 10,
  createdAt: "2026-12-19T10:00:00Z",
  expiresAt: "2027-01-18T10:00:00Z",
  status: "active",
};

describe("GovernanceDelegation Components (Issue #822)", () => {
  describe("GovernanceDelegationModal", () => {
    it("renders modal and validates address and weight inputs", async () => {
      const onCreated = vi.fn();
      const onOpenChange = vi.fn();
      const submitDelegation = vi.fn().mockResolvedValue(SERVER_DELEGATION);

      render(
        <GovernanceDelegationModal
          keyId="k-1"
          userAddress={ADDR_ME}
          availableKeys={10}
          open={true}
          onOpenChange={onOpenChange}
          submitDelegation={submitDelegation}
          onDelegationCreated={onCreated}
        />
      );

      expect(screen.getByTestId("governance-delegation-modal")).toBeInTheDocument();
      expect(screen.getByText("Delegate Creator Key Votes")).toBeInTheDocument();
      expect(screen.getByText(/never transfers key custody/i)).toBeInTheDocument();

      const addrInput = screen.getByTestId("input-delegate-address");
      fireEvent.change(addrInput, { target: { value: "invalid-key" } });
      expect(screen.getByText(/Invalid Stellar Ed25519 public address/i)).toBeInTheDocument();

      fireEvent.change(addrInput, { target: { value: ADDR_DELEGATE } });
      expect(screen.queryByText(/Invalid Stellar Ed25519 public address/i)).not.toBeInTheDocument();

      const submitBtn = screen.getByTestId("confirm-delegation-button");
      fireEvent.click(submitBtn);

      await waitFor(() => expect(onCreated).toHaveBeenCalledTimes(1));
      const created = onCreated.mock.calls[0][0] as GovernanceDelegation;
      expect(submitDelegation).toHaveBeenCalledWith(
        expect.objectContaining({
          keyId: "k-1",
          delegatorAddress: ADDR_ME,
          delegateAddress: ADDR_DELEGATE,
        })
      );
      expect(created.id).toBe("del-server-1");
      expect(created.status).toBe("active");
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });

    it("shows a failed state and does not mark the delegation active when submission fails", async () => {
      const onCreated = vi.fn();
      const submitDelegation = vi
        .fn()
        .mockRejectedValue(new Error("Delegation rejected by the server"));

      render(
        <GovernanceDelegationModal
          keyId="k-1"
          userAddress={ADDR_ME}
          availableKeys={10}
          open={true}
          onOpenChange={vi.fn()}
          submitDelegation={submitDelegation}
          onDelegationCreated={onCreated}
        />
      );

      fireEvent.change(screen.getByTestId("input-delegate-address"), {
        target: { value: ADDR_DELEGATE },
      });
      fireEvent.click(screen.getByTestId("confirm-delegation-button"));

      await waitFor(() =>
        expect(screen.getByTestId("delegation-error-message")).toHaveTextContent(
          /Delegation rejected by the server/i
        )
      );
      expect(onCreated).not.toHaveBeenCalled();
    });

    it("enforces whitelist when enabled and shows error for non-whitelisted address", async () => {
      const onCreated = vi.fn();
      const submitDelegation = vi.fn();
      render(
        <GovernanceDelegationModal
          keyId="k-1"
          userAddress={ADDR_ME}
          availableKeys={10}
          whitelistEnabled={true}
          whitelistedAddresses={[ADDR_OTHER]}
          open={true}
          onOpenChange={vi.fn()}
          submitDelegation={submitDelegation}
          onDelegationCreated={onCreated}
        />
      );

      const addrInput = screen.getByTestId("input-delegate-address");
      fireEvent.change(addrInput, { target: { value: ADDR_DELEGATE } });

      const submitBtn = screen.getByTestId("confirm-delegation-button");
      fireEvent.click(submitBtn);

      expect(onCreated).not.toHaveBeenCalled();
      expect(submitDelegation).not.toHaveBeenCalled();
      expect(screen.getByTestId("delegation-error-message")).toHaveTextContent(
        /creator key whitelist/i
      );
    });
  });

  describe("GovernanceDelegationList", () => {
    const sampleDelegations: GovernanceDelegation[] = [
      {
        id: "del-1",
        keyId: "k-1",
        delegatorAddress: ADDR_ME,
        delegateAddress: ADDR_DELEGATE,
        scope: "all",
        votingWeight: 5,
        createdAt: "2026-11-20T10:00:00Z",
        expiresAt: "2026-12-20T10:00:00Z",
        status: "active",
      },
    ];

    it("renders delegations, shows active badge, and allows revocation", () => {
      const onRevoke = vi.fn();
      const onOpenNew = vi.fn();

      render(
        <GovernanceDelegationList
          keyId="k-1"
          userAddress={ADDR_ME}
          delegations={sampleDelegations}
          onRevoke={onRevoke}
          onOpenNewDelegation={onOpenNew}
        />
      );

      const listContainer = screen.getByTestId("governance-delegation-list");
      expect(listContainer).toBeInTheDocument();
      const card = screen.getByTestId("delegation-card-del-1");
      expect(within(card).getByText("Active")).toBeInTheDocument();
      expect(within(card).getByText(/5 votes/i)).toBeInTheDocument();

      const revokeBtn = screen.getByTestId("revoke-delegation-del-1");
      fireEvent.click(revokeBtn);
      expect(onRevoke).toHaveBeenCalledWith("del-1");

      const delegateBtn = screen.getByTestId("open-delegate-modal-btn");
      fireEvent.click(delegateBtn);
      expect(onOpenNew).toHaveBeenCalledTimes(1);
    });

    it("does not show a pending delegation as active", () => {
      const pending: GovernanceDelegation[] = [
        {
          ...sampleDelegations[0],
          id: "del-pending",
          status: "active",
          expiresAt: new Date(Date.now() - 1000).toISOString(),
        },
      ];

      render(
        <GovernanceDelegationList
          keyId="k-1"
          userAddress={ADDR_ME}
          delegations={pending}
          onRevoke={vi.fn()}
          onOpenNewDelegation={vi.fn()}
        />
      );

      const card = screen.getByTestId("delegation-card-del-pending");
      expect(within(card).queryByText("Active")).not.toBeInTheDocument();
    });
  });
});
