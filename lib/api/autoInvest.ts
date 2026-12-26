import { API_BASE, authHeaders } from "./shared";
import { readErrorMessage } from "./errors";
import type { Invoice } from "./types";

export interface AutoInvestRulePayload {
  sectors: string[];
  min_yield: number;
  max_invoice_age_days: number;
  max_amount_per_invoice: number;
  is_enabled: boolean;
  updated_at?: string;
}

export interface AutoInvestRuleResponse {
  address: string;
  /** `null` before the investor has ever configured a rule. */
  rule: AutoInvestRulePayload | null;
}

export async function fetchAutoInvestRule(
  address: string,
  token?: string,
): Promise<AutoInvestRuleResponse> {
  const params = new URLSearchParams({ address });
  const res = await fetch(`${API_BASE}/auto-invest/rule?${params.toString()}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch auto-invest rule");
  return res.json();
}

export interface SetAutoInvestRuleResult {
  success: boolean;
  /** Soroban transaction hash for the `set_auto_invest_rule` call. */
  tx_hash?: string;
}

export async function setAutoInvestRule(
  address: string,
  rule: AutoInvestRulePayload,
  token?: string,
): Promise<SetAutoInvestRuleResult> {
  const res = await fetch(`${API_BASE}/auto-invest/rule`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...authHeaders(token) },
    body: JSON.stringify({ address, ...rule }),
  });
  if (!res.ok) throw new Error("Failed to save auto-invest rule");
  return res.json();
}

export async function disableAutoInvest(
  address: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/auto-invest/disable`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders(token) },
    body: JSON.stringify({ address }),
  });
  if (!res.ok) throw new Error("Failed to disable auto-invest");
  return res.json();
}

/** One `AutoInvestExecuted` event: an invoice the protocol bought on the
 * investor's behalf because it matched their rule. */
export interface AutoInvestExecutedEvent {
  id: string;
  invoice_id: string;
  invoice_title: string;
  amount: number;
  yield_percentage: number;
  sector?: string;
  executed_at: string;
  tx_hash?: string;
}

export async function fetchAutoInvestExecutedEvents(
  address: string,
  limit = 5,
  token?: string,
): Promise<AutoInvestExecutedEvent[]> {
  const params = new URLSearchParams({ address, limit: String(limit) });
  const res = await fetch(
    `${API_BASE}/auto-invest/events?${params.toString()}`,
    { headers: authHeaders(token) },
  );
  if (!res.ok) throw new Error("Failed to fetch auto-invest activity");
  return res.json();
}

/* ─── Auto-invest rules list (#823) ─────────────────────────────────────────
 * Saved per-wallet rules managed from AutoInvestRulesPage: list, create,
 * update, pause/resume, and delete.
 */

export interface SavedAutoInvestRule {
  id: string;
  name: string;
  category: string;
  minYield: number;
  maxFaceValue: number;
  riskTier: string;
  maxPerInvoice: number;
  isEnabled: boolean;
  createdAt: string;
}

export type SavedAutoInvestRuleInput = Omit<SavedAutoInvestRule, "id" | "createdAt">;

export async function fetchAutoInvestRules(
  wallet: string,
  token?: string,
): Promise<SavedAutoInvestRule[]> {
  const params = new URLSearchParams({ address: wallet });
  const res = await fetch(`${API_BASE}/auto-invest/rules?${params.toString()}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch auto-invest rules");
  const json = await res.json();
  return Array.isArray(json) ? json : (json.rules ?? []);
}

export async function createAutoInvestRule(
  wallet: string,
  rule: SavedAutoInvestRuleInput,
  token?: string,
): Promise<SavedAutoInvestRule> {
  const res = await fetch(`${API_BASE}/auto-invest/rules`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders(token) },
    body: JSON.stringify({ address: wallet, ...rule }),
  });
  if (!res.ok) {
    const msg = await readErrorMessage(res, "Failed to create auto-invest rule");
    throw new Error(msg);
  }
  return res.json();
}

export async function updateAutoInvestRule(
  wallet: string,
  id: string,
  rule: SavedAutoInvestRuleInput,
  token?: string,
): Promise<SavedAutoInvestRule> {
  const res = await fetch(
    `${API_BASE}/auto-invest/rules/${encodeURIComponent(id)}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
      body: JSON.stringify({ address: wallet, ...rule }),
    },
  );
  if (!res.ok) {
    const msg = await readErrorMessage(res, "Failed to update auto-invest rule");
    throw new Error(msg);
  }
  return res.json();
}

export async function setAutoInvestRuleEnabled(
  wallet: string,
  id: string,
  isEnabled: boolean,
  token?: string,
): Promise<SavedAutoInvestRule> {
  const res = await fetch(
    `${API_BASE}/auto-invest/rules/${encodeURIComponent(id)}/enabled`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", ...authHeaders(token) },
      body: JSON.stringify({ address: wallet, is_enabled: isEnabled }),
    },
  );
  if (!res.ok) {
    const msg = await readErrorMessage(
      res,
      "Failed to update auto-invest rule status",
    );
    throw new Error(msg);
  }
  return res.json();
}

export async function deleteAutoInvestRule(
  wallet: string,
  id: string,
  token?: string,
): Promise<void> {
  const params = new URLSearchParams({ address: wallet });
  const res = await fetch(
    `${API_BASE}/auto-invest/rules/${encodeURIComponent(id)}?${params.toString()}`,
    {
      method: "DELETE",
      headers: authHeaders(token),
    },
  );
  if (!res.ok) {
    const msg = await readErrorMessage(res, "Failed to delete auto-invest rule");
    throw new Error(msg);
  }
}

/* ─── Invoice auto-rollover (#545) ─────────────────────────────────────────
 * At maturity, a funded position is reinvested into an invoice that matches
 * the rollover criteria. Saving submits `set_rollover_config`, the kill switch
 * submits `disable_rollover`, and the activity list is the `RolloverExecuted`
 * event log indexed by the backend.
 */

export interface RolloverConfigPayload {
  sector: string;
  min_yield: number;
  max_invoice_age: number;
  max_amount: number;
  is_enabled: boolean;
  updated_at?: string;
}

export interface RolloverConfigResponse {
  address: string;
  /** `null` before the investor has ever configured a rollover. */
  config: RolloverConfigPayload | null;
}

export async function fetchRolloverConfig(
  address: string,
  token?: string,
): Promise<RolloverConfigResponse> {
  const params = new URLSearchParams({ address });
  const res = await fetch(`${API_BASE}/rollover/config?${params.toString()}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch rollover config");
  return res.json();
}

export async function setRolloverConfig(
  address: string,
  config: RolloverConfigPayload,
  token?: string,
): Promise<{ success: boolean; tx_hash?: string }> {
  const res = await fetch(`${API_BASE}/rollover/config`, {
    method: "PUT",
    headers: { "Content-Type": "application/json", ...authHeaders(token) },
    body: JSON.stringify({ address, method: "set_rollover_config", ...config }),
  });
  if (!res.ok) throw new Error("Failed to save rollover config");
  return res.json();
}

export async function disableRollover(
  address: string,
  token?: string,
): Promise<{ success: boolean }> {
  const res = await fetch(`${API_BASE}/rollover/disable`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders(token) },
    body: JSON.stringify({ address, method: "disable_rollover" }),
  });
  if (!res.ok) throw new Error("Failed to disable rollover");
  return res.json();
}

/** One `RolloverExecuted` event: a matured position reinvested automatically. */
export interface RolloverExecutedEvent {
  id: string;
  invoice_id: string;
  invoice_title: string;
  amount: number;
  yield_percentage: number;
  sector?: string;
  executed_at: string;
  tx_hash?: string;
}

export async function fetchRolloverExecutedEvents(
  address: string,
  limit = 5,
  token?: string,
): Promise<RolloverExecutedEvent[]> {
  const params = new URLSearchParams({ address, limit: String(limit) });
  const res = await fetch(`${API_BASE}/rollover/events?${params.toString()}`, {
    headers: authHeaders(token),
  });
  if (!res.ok) throw new Error("Failed to fetch rollover activity");
  return res.json();
}

// ---------------------------------------------------------------------------
// Issuer announcements (#502)
