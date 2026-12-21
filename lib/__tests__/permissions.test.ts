import { describe, it, expect } from "vitest";
import { PERMISSIONS, hasPermission, type TeamAction, type TeamRole } from "../permissions";

const ACTIONS: TeamAction[] = [
  "invite_member",
  "remove_member",
  "change_role",
  "publish_invoice",
  "cancel_invoice",
  "relist_invoice",
  "edit_invoice",
  "view_invoices",
  "view_earnings",
  "manage_billing",
  "view_team",
];

const EXPECTED: Record<TeamRole, TeamAction[]> = {
  Owner: ACTIONS,
  Finance: [
    "publish_invoice",
    "cancel_invoice",
    "relist_invoice",
    "edit_invoice",
    "view_invoices",
    "view_earnings",
    "view_team",
  ],
  Operator: ["cancel_invoice", "relist_invoice", "edit_invoice", "view_invoices", "view_team"],
  Viewer: ["view_invoices", "view_team"],
};

const ROLES = Object.keys(EXPECTED) as TeamRole[];

describe("lib/permissions", () => {
  it("defines exactly the four team roles", () => {
    expect(Object.keys(PERMISSIONS).sort()).toEqual([...ROLES].sort());
  });

  describe.each(ROLES)("%s", (role) => {
    it.each(ACTIONS)(`%s`, (action) => {
      expect(hasPermission(role, action)).toBe(EXPECTED[role].includes(action));
    });
  });

  it("keeps roles in descending privilege order", () => {
    for (let i = 1; i < ROLES.length; i += 1) {
      const higher = PERMISSIONS[ROLES[i - 1]];
      for (const action of PERMISSIONS[ROLES[i]]) {
        expect(higher.has(action)).toBe(true);
      }
    }
  });

  it("restricts team and billing management to Owner", () => {
    for (const action of ["invite_member", "remove_member", "change_role", "manage_billing"] as const) {
      expect(ROLES.filter((r) => hasPermission(r, action))).toEqual(["Owner"]);
    }
  });

  it("treats unknown or missing roles as Viewer", () => {
    for (const role of ["Admin", "", undefined] as unknown as TeamRole[]) {
      for (const action of ACTIONS) {
        expect(hasPermission(role, action)).toBe(EXPECTED.Viewer.includes(action));
      }
    }
  });

  it("denies unknown actions", () => {
    expect(hasPermission("Owner", "delete_everything" as TeamAction)).toBe(false);
  });
});
