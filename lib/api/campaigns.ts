/** Active fee-promotion campaigns (#600). */

import { apiClient, asRecord, isCancelledError, numberFrom, stringFrom } from "./shared";
import type { Campaign } from "@/lib/promotions";

function normalizeCampaign(payload: unknown): Campaign | null {
  const record = asRecord(payload);
  const id = stringFrom(record.id ?? record.campaign_id);
  if (!id) return null;

  return {
    id,
    title: stringFrom(record.title, "Fee promotion"),
    discountPercentage: numberFrom(record.discount_percentage ?? record.discountPercentage),
    startsAt: stringFrom(record.starts_at ?? record.startsAt),
    endsAt: stringFrom(record.ends_at ?? record.endsAt),
    remainingBudget: numberFrom(record.remaining_budget ?? record.remainingBudget),
    eligibility: stringFrom(record.eligibility, "All") === "Allowlist" ? "Allowlist" : "All",
    allowlist: Array.isArray(record.allowlist)
      ? record.allowlist.filter((entry): entry is string => typeof entry === "string")
      : [],
  };
}

/** Returns an empty list on failure so the marketplace never invents an offer. */
export async function fetchActiveCampaigns(signal?: AbortSignal): Promise<Campaign[]> {
  try {
    const payload = await apiClient.get<unknown>("/campaigns/active", { signal });
    const root = asRecord(payload);
    const rows = Array.isArray(root.campaigns)
      ? root.campaigns
      : Array.isArray(payload)
        ? payload
        : [];
    return rows.map(normalizeCampaign).filter((campaign): campaign is Campaign => campaign !== null);
  } catch (error) {
    if (isCancelledError(error)) throw error;
    return [];
  }
}
