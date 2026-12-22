import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AccountDeletionConflictError,
  isAccountDeletionConflictError,
  requestAccountDeletion,
} from "@/lib/api/account";
import { normalizeAdminUserRowExtended, normalizeAdminUsersExtendedResponse } from "@/lib/api/adminUsers";
import { normalizeInvoiceCover } from "@/lib/api/invoices";
import { normalizeNotification } from "@/lib/api/notifications";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("API unknown boundaries (#854)", () => {
  it("normalizeNotification validates field types instead of spreading raw", () => {
    const normalized = normalizeNotification({
      id: 7,
      title: { html: "<b>x</b>" },
      is_read: "true",
      createdAt: "2026-09-01T00:00:00Z",
      unexpected: "dropped",
    });
    expect(normalized.id).toBe("7");
    expect(normalized.title).toBeUndefined();
    expect(normalized.read).toBe(true);
    expect(normalized.is_read).toBe(true);
    expect(normalized.created_at).toBe("2026-09-01T00:00:00Z");
    expect(normalized).not.toHaveProperty("unexpected");
    expect(normalizeNotification(null).read).toBe(false);
    expect(normalizeNotification("junk").id).toBe("");
  });

  it("normalizeAdminUserRowExtended narrows role, tier and kyc status", () => {
    const row = normalizeAdminUserRowExtended({
      wallet: "GABC",
      role: "superuser",
      accreditation_tier: "QUALIFIED",
      kyc_status: "in-review",
      flagged: "false",
      email: 42,
    });
    expect(row.role).toBe("user");
    // Case-insensitive tier match, as before.
    expect(row.accreditation_tier).toBe("qualified");
    expect(row.kyc_status).toBe("flagged");
    expect(row.flagged).toBe(false);
    expect(row.email).toBe("42");

    const flagged = normalizeAdminUserRowExtended({
      wallet: "GABC",
      flagged: true,
      kyc_status: "approved",
    });
    expect(flagged.kyc_status).toBe("flagged");
  });

  it("normalizeAdminUsersExtendedResponse tolerates non-array payloads", () => {
    expect(normalizeAdminUsersExtendedResponse(null)).toEqual({
      users: [],
      has_more: false,
      next_cursor: null,
    });
    const page = normalizeAdminUsersExtendedResponse({
      users: [{ wallet: "GABC" }, "junk"],
      has_more: "true",
      next_cursor: 9,
    });
    expect(page.users).toHaveLength(2);
    expect(page.users[1].wallet).toBe("");
    expect(page.has_more).toBe(true);
    expect(page.next_cursor).toBe("9");
  });

  it("normalizeInvoiceCover rejects non-numeric amounts", () => {
    const cover = normalizeInvoiceCover(
      { staked: "lots", max_cover: "100", user_released: "yes" },
      "inv-1",
    );
    expect(cover.invoice_id).toBe("inv-1");
    expect(cover.staked).toBe(0);
    expect(cover.max_cover).toBe(100);
    expect(cover.remaining_capacity).toBe(100);
    expect(cover.user_released).toBe(false);
    expect(normalizeInvoiceCover(undefined, "inv-2").staked).toBe(0);
  });

  it("isAccountDeletionConflictError validates blocking reasons", () => {
    expect(
      isAccountDeletionConflictError(
        new AccountDeletionConflictError([{ reason: "open invoice" }]),
      ),
    ).toBe(true);
    expect(
      isAccountDeletionConflictError({
        status: 409,
        blocking_reasons: [{ reason: "open invoice", details: "inv-1" }],
      }),
    ).toBe(true);
    expect(
      isAccountDeletionConflictError({
        status: 409,
        blocking_reasons: [{ nope: true }],
      }),
    ).toBe(false);
    expect(isAccountDeletionConflictError(new Error("nope"))).toBe(false);
    expect(isAccountDeletionConflictError(null)).toBe(false);
  });

  it("requestAccountDeletion throws a typed conflict with validated reasons", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        status: 409,
        ok: false,
        json: async () => ({
          blocking_reasons: [
            { reason: "open invoice", details: "inv-1" },
            { reason: 42 },
            "junk",
          ],
        }),
      })),
    );

    const error = await requestAccountDeletion("token").catch(
      (caught: unknown) => caught,
    );
    expect(error).toBeInstanceOf(AccountDeletionConflictError);
    if (isAccountDeletionConflictError(error)) {
      expect(error.status).toBe(409);
      expect(error.blocking_reasons).toEqual([
        { reason: "open invoice", details: "inv-1" },
      ]);
    } else {
      throw new Error("expected a deletion conflict error");
    }
  });
});
