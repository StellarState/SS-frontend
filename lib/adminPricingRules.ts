export interface RiskWeightValue {
  key: string;
  weight: number;
}

export interface DiscountRateValue {
  risk_tier: string;
  tenor_days: number;
  rate_percentage: number;
}

export function isValidEffectiveDate(date: string, now: number = Date.now()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const parsed = Date.parse(`${date}T00:00:00.000Z`);
  if (!Number.isFinite(parsed) || new Date(parsed).toISOString().slice(0, 10) !== date) return false;
  return date >= new Date(now).toISOString().slice(0, 10);
}

export function validateRiskWeights(
  factors: readonly RiskWeightValue[],
  requiredTotal: number,
): string[] {
  const errors: string[] = [];
  if (factors.length === 0) return ["At least one risk factor is required."];

  if (factors.some((factor) => !Number.isFinite(factor.weight) || factor.weight < 0)) {
    errors.push("Each risk weight must be a non-negative number.");
  }

  const total = factors.reduce((sum, factor) => sum + factor.weight, 0);
  if (!Number.isFinite(requiredTotal) || Math.abs(total - requiredTotal) > 1e-8) {
    errors.push(`Risk weights must sum to ${requiredTotal}.`);
  }

  return errors;
}

export function validateDiscountRates(
  rates: readonly DiscountRateValue[],
  options: {
    minRate?: number;
    maxRate?: number;
    riskTiers?: readonly string[];
    tenorBands?: readonly number[];
  } = {},
): string[] {
  const minRate = options.minRate ?? 0;
  const maxRate = options.maxRate ?? 100;
  const riskTiers = options.riskTiers ?? ["A", "B", "C", "D"];
  const errors: string[] = [];

  if (rates.length === 0) return ["At least one discount rate is required."];
  const rateKeys = rates.map((rate) => `${rate.risk_tier}:${rate.tenor_days}`);
  if (new Set(rateKeys).size !== rateKeys.length) {
    errors.push("Each risk tier and tenor band must have exactly one rate.");
  }
  if (rates.some((rate) =>
    !Number.isFinite(rate.rate_percentage) ||
    rate.rate_percentage < minRate ||
    rate.rate_percentage > maxRate ||
    !Number.isFinite(rate.tenor_days) ||
    rate.tenor_days <= 0,
  )) {
    errors.push(`Rates must be between ${minRate} and ${maxRate}, with a positive tenor.`);
  }

  const tenorBands = options.tenorBands ?? [...new Set(rates.map((rate) => rate.tenor_days))];
  for (const tenor of tenorBands) {
    for (const tier of riskTiers) {
      if (!rates.some((rate) => rate.risk_tier === tier && rate.tenor_days === tenor)) {
        errors.push(`A rate is required for risk tier ${tier} and ${tenor} days.`);
      }
    }
    const tierRates = riskTiers
      .map((tier) => rates.find((rate) => rate.risk_tier === tier && rate.tenor_days === tenor))
      .filter((rate): rate is DiscountRateValue => Boolean(rate));

    for (let index = 1; index < tierRates.length; index += 1) {
      if (tierRates[index].rate_percentage < tierRates[index - 1].rate_percentage) {
        errors.push(`Discount rates must not decrease as risk tier increases for ${tenor} days.`);
        break;
      }
    }
  }

  return [...new Set(errors)];
}