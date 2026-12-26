import { API_BASE, authHeaders } from "./shared";
import { arrayField, asRecord, booleanField, enumField, firstDefined, nullableStringField, optionalStringField, stringField } from "@/lib/unknown";
import { readErrorMessage } from "./errors";
import { normalizeKycStatus } from "./kyc";
import type { KycStatus } from "./kyc";

export type AdminUserRole = "user" | "seller" | "admin";

export interface AdminUserRow {
  wallet: string;
  role: AdminUserRole;
  suspended: boolean;
  joined_at: string;
}

export interface AdminUserRowExtended extends AdminUserRow {
  email: string;
  kyc_status: KycStatus;
  kyc_submitted_at?: string;
  accreditation_tier: "unaccredited" | "accredited" | "qualified";
  flagged: boolean;
  flag_reason?: string;
}

export async function fetchAdminUsers(
  search = "",
  cursor?: string,
  token?: string,
): Promise<AdminUsersResponse> {
  const params = new URLSearchParams();
  if (search) params.set("search", search);
  if (cursor) params.set("cursor", cursor);

  const res = await fetch(`${API_BASE}/admin/users?${params}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, "Failed to fetch users"));
  }
  return res.json();
}

export async function flagUser(
  wallet: string,
  reason: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/admin/users/${wallet}/flag`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders(token) },
    body: JSON.stringify({ reason }),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, "Failed to flag user"));
  }
  return res.json();
}

export function normalizeAdminUsersExtendedResponse(
  input: unknown,
): AdminUsersExtendedResponse {
  const raw = asRecord(input);
  const list = Array.isArray(input) ? input : arrayField(raw, ["users"]);
  return {
    users: list.map(normalizeAdminUserRowExtended),
    has_more: booleanField(raw, ["has_more"]),
    next_cursor: nullableStringField(raw, ["next_cursor"]),
  };
}

export async function suspendAdminUser(
  wallet: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/admin/users/${wallet}/suspend`, {
    method: "POST",
    headers: authHeaders(token),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, "Failed to suspend user"));
  }
  return res.json();
}

export async function unflagUser(
  wallet: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/admin/users/${wallet}/unflag`, {
    method: "POST",
    headers: authHeaders(token),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, "Failed to unflag user"));
  }
  return res.json();
}

export async function unsuspendAdminUser(
  wallet: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/admin/users/${wallet}/unsuspend`, {
    method: "POST",
    headers: authHeaders(token),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, "Failed to unsuspend user"));
  }
  return res.json();
}

export async function updateAdminUserRole(
  wallet: string,
  role: AdminUserRole,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/admin/users/${wallet}/role`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", ...authHeaders(token) },
    body: JSON.stringify({ role }),
  });
  if (!res.ok) {
    throw new Error(await readErrorMessage(res, "Failed to update role"));
  }
  return res.json();
}

export interface AdminUsersResponse {
  users: AdminUserRow[];
  has_more: boolean;
  next_cursor: string | null;
}

export interface AdminUsersExtendedResponse {
  users: AdminUserRowExtended[];
  has_more: boolean;
  next_cursor: string | null;
}

const ADMIN_USER_ROLES: AdminUserRole[] = ["user", "seller", "admin"];

export function normalizeAdminUserRowExtended(
  input: unknown,
): AdminUserRowExtended {
  const raw = asRecord(input);
  const accreditation = stringField(
    raw,
    ["accreditation_tier", "accreditationTier"],
    "unaccredited",
  ).toLowerCase();
  const flagged = booleanField(raw, ["flagged", "is_flagged", "isFlagged"]);

  return {
    wallet: stringField(raw, ["wallet", "address"]),
    role: enumField(raw, ["role"], ADMIN_USER_ROLES, "user"),
    suspended: booleanField(raw, ["suspended"]),
    joined_at: stringField(raw, ["joined_at", "joinedAt", "created_at"]),
    email: stringField(raw, ["email"]),
    kyc_status: flagged
      ? "flagged"
      : normalizeKycStatus(firstDefined(raw, ["kyc_status", "kycStatus"])),
    kyc_submitted_at: optionalStringField(raw, [
      "kyc_submitted_at",
      "kycSubmittedAt",
      "submitted_at",
    ]),
    accreditation_tier:
      ADMIN_USER_ACCREDITATION_TIERS.find(
        (option) => option === accreditation,
      ) ?? "unaccredited",
    flagged,
    flag_reason: optionalStringField(raw, ["flag_reason", "flagReason"]),
  };
}

const ADMIN_USER_ACCREDITATION_TIERS: AdminUserRowExtended["accreditation_tier"][] =
  ["unaccredited", "accredited", "qualified"];
