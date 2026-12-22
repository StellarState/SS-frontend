import type { FeeScheduleItem, FeeType } from "@/lib/api/fees";

export const SAMPLE_INVESTMENT = 10_000;

export const FEE_TYPE_ORDER: FeeType[] = [
  "investment_fee",
  "secondary_market_fee",
  "settlement_fee",
  "early_exit_penalty",
];

export function formatFeeCurrency(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "XLM",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}

export function calculateFee(amount: number, rate: number): number {
  return (amount * rate) / 100;
}

export interface WorkedFeeExamples {
  investmentFee?: FeeScheduleItem;
  secondaryFee?: FeeScheduleItem;
  settlementFee?: FeeScheduleItem;
  earlyExitFee?: FeeScheduleItem;
  investmentFeeAmount: number;
  netAfterInvestment: number;
  secondaryFeeAmount: number;
  netAfterSecondary: number;
  settlementFeeAmount: number;
  netAfterSettlement: number;
  earlyExitAmount: number;
  netAfterEarlyExit: number;
}

/** Compute worked fee amounts for the sample investment across all fee types. */
export function computeWorkedFeeExamples(
  fees: FeeScheduleItem[],
  sampleAmount = SAMPLE_INVESTMENT,
): WorkedFeeExamples {
  const investmentFee = fees.find((f) => f.fee_type === "investment_fee");
  const secondaryFee = fees.find((f) => f.fee_type === "secondary_market_fee");
  const settlementFee = fees.find((f) => f.fee_type === "settlement_fee");
  const earlyExitFee = fees.find((f) => f.fee_type === "early_exit_penalty");

  const investmentFeeAmount = investmentFee
    ? calculateFee(sampleAmount, investmentFee.rate_percentage)
    : 0;
  const netAfterInvestment = sampleAmount - investmentFeeAmount;

  const secondaryFeeAmount = secondaryFee
    ? calculateFee(netAfterInvestment, secondaryFee.rate_percentage)
    : 0;
  const netAfterSecondary = netAfterInvestment - secondaryFeeAmount;

  const settlementFeeAmount = settlementFee
    ? calculateFee(sampleAmount, settlementFee.rate_percentage)
    : 0;
  const netAfterSettlement = sampleAmount - settlementFeeAmount;

  const earlyExitAmount = earlyExitFee
    ? calculateFee(sampleAmount, earlyExitFee.rate_percentage)
    : 0;
  const netAfterEarlyExit = sampleAmount - earlyExitAmount;

  return {
    investmentFee,
    secondaryFee,
    settlementFee,
    earlyExitFee,
    investmentFeeAmount,
    netAfterInvestment,
    secondaryFeeAmount,
    netAfterSecondary,
    settlementFeeAmount,
    netAfterSettlement,
    earlyExitAmount,
    netAfterEarlyExit,
  };
}
