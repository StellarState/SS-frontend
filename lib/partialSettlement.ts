export interface PartialSettlementAllocationInput {
  amount_received: number;
  principal: number;
  fees: number;
  reserve: number;
}

export interface PartialSettlementPosition {
  investor_address: string;
  principal_owed: number;
}

export interface PartialSettlementPositionDistribution {
  investor_address: string;
  principal: number;
  fees: number;
  reserve: number;
  total: number;
}

export function validatePartialSettlementAllocation(
  allocation: PartialSettlementAllocationInput,
  tolerance = 0.0000001,
): string[] {
  const fields = [allocation.amount_received, allocation.principal, allocation.fees, allocation.reserve];
  if (fields.some((value) => !Number.isFinite(value) || value < 0)) {
    return ["Payment, principal, fees, and reserve must be non-negative finite amounts."];
  }
  const allocated = allocation.principal + allocation.fees + allocation.reserve;
  return Math.abs(allocated - allocation.amount_received) <= tolerance
    ? []
    : ["Principal, fees, and reserve must equal the received payment."];
}

function roundXlm(value: number): number {
  return Math.round(value * 10_000_000) / 10_000_000;
}

function distribute(amount: number, weights: readonly number[]): number[] {
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);
  if (weights.length === 0 || totalWeight <= 0) return weights.map(() => 0);
  // The rounding remainder goes to the last position that is owed anything,
  // so a zero-weight position never receives dust.
  let lastWeighted = -1;
  weights.forEach((weight, index) => {
    if (weight > 0) lastWeighted = index;
  });
  let assigned = 0;
  return weights.map((weight, index) => {
    if (weight <= 0) return 0;
    if (index === lastWeighted) return roundXlm(amount - assigned);
    const share = roundXlm(amount * weight / totalWeight);
    assigned += share;
    return share;
  });
}

export function previewPartialSettlementDistributions(
  positions: readonly PartialSettlementPosition[],
  allocation: PartialSettlementAllocationInput,
): PartialSettlementPositionDistribution[] {
  if (validatePartialSettlementAllocation(allocation).length > 0) return [];
  const weights = positions.map((position) => Math.max(0, position.principal_owed));
  if (weights.some((weight) => !Number.isFinite(weight))) return [];
  const principal = distribute(allocation.principal, weights);
  const fees = distribute(allocation.fees, weights);
  const reserve = distribute(allocation.reserve, weights);
  return positions.map((position, index) => ({
    investor_address: position.investor_address,
    principal: principal[index],
    fees: fees[index],
    reserve: reserve[index],
    total: roundXlm(principal[index] + fees[index] + reserve[index]),
  }));
}