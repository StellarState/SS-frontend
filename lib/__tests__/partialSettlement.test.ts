import { describe, it, expect } from "vitest";
import {
  previewPartialSettlementDistributions,
  validatePartialSettlementAllocation,
  type PartialSettlementAllocationInput,
} from "../partialSettlement";

const allocation = (
  principal: number,
  fees = 0,
  reserve = 0,
  amount_received = principal + fees + reserve,
): PartialSettlementAllocationInput => ({ amount_received, principal, fees, reserve });

const pos = (investor_address: string, principal_owed: number) => ({ investor_address, principal_owed });

describe("lib/partialSettlement", () => {
  describe("validatePartialSettlementAllocation", () => {
    it("accepts an allocation that sums to the payment", () => {
      expect(validatePartialSettlementAllocation(allocation(24, 3, 3))).toEqual([]);
    });

    it("rejects an allocation that does not sum to the payment", () => {
      expect(validatePartialSettlementAllocation(allocation(24, 3, 3, 31))).toEqual([
        "Principal, fees, and reserve must equal the received payment.",
      ]);
    });

    it("allows a difference within the tolerance only", () => {
      expect(validatePartialSettlementAllocation(allocation(10, 0, 0, 10.00000001))).toEqual([]);
      expect(validatePartialSettlementAllocation(allocation(10, 0, 0, 10.000001))).toHaveLength(1);
    });

    it("rejects negative, NaN and infinite amounts", () => {
      const msg = ["Payment, principal, fees, and reserve must be non-negative finite amounts."];
      expect(validatePartialSettlementAllocation(allocation(-1, 1, 0, 0))).toEqual(msg);
      expect(validatePartialSettlementAllocation(allocation(Number.NaN))).toEqual(msg);
      expect(validatePartialSettlementAllocation(allocation(Number.POSITIVE_INFINITY))).toEqual(msg);
    });
  });

  describe("previewPartialSettlementDistributions", () => {
    it("splits each bucket pro rata by principal owed", () => {
      const result = previewPartialSettlementDistributions(
        [pos("A", 100), pos("B", 200)],
        allocation(24, 3, 3),
      );
      expect(result).toEqual([
        { investor_address: "A", principal: 8, fees: 1, reserve: 1, total: 10 },
        { investor_address: "B", principal: 16, fees: 2, reserve: 2, total: 20 },
      ]);
    });

    it("rounds to 7 decimals and gives the remainder to the last weighted position", () => {
      const result = previewPartialSettlementDistributions(
        [pos("A", 1), pos("B", 1), pos("C", 1)],
        allocation(1),
      );
      expect(result.map((r) => r.principal)).toEqual([0.3333333, 0.3333333, 0.3333334]);
      const sum = result.reduce((s, r) => s + r.principal, 0);
      expect(sum).toBeCloseTo(1, 7);
    });

    it("never allocates dust to a position owed nothing", () => {
      const result = previewPartialSettlementDistributions(
        [pos("A", 1), pos("B", 1), pos("C", 1), pos("D", 0)],
        allocation(1),
      );
      expect(result[3].principal).toBe(0);
      expect(result[3].total).toBe(0);
      expect(result[2].principal).toBe(0.3333334);
    });

    it("treats negative principal owed as zero", () => {
      const result = previewPartialSettlementDistributions(
        [pos("A", -50), pos("B", 50)],
        allocation(10),
      );
      expect(result.map((r) => r.principal)).toEqual([0, 10]);
    });

    it("returns zeros when nobody is owed anything", () => {
      const result = previewPartialSettlementDistributions(
        [pos("A", 0), pos("B", 0)],
        allocation(10),
      );
      expect(result.map((r) => r.total)).toEqual([0, 0]);
    });

    it("handles large values without losing the total", () => {
      const result = previewPartialSettlementDistributions(
        [pos("A", 1), pos("B", 1)],
        allocation(1_000_000_000_000, 2_000, 0),
      );
      expect(result[0].principal).toBe(500_000_000_000);
      expect(result[1].principal).toBe(500_000_000_000);
      expect(result[0].total + result[1].total).toBe(1_000_000_002_000);
    });

    it("returns nothing for an invalid allocation or bad weights", () => {
      expect(previewPartialSettlementDistributions([pos("A", 1)], allocation(10, 0, 0, 11))).toEqual([]);
      expect(previewPartialSettlementDistributions([pos("A", Number.NaN)], allocation(10))).toEqual([]);
      expect(previewPartialSettlementDistributions([], allocation(10))).toEqual([]);
    });
  });
});
