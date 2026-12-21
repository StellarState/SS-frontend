export interface SampleDataEntry { id: string; label: string; reason?: string; }
export const SAMPLE_DATA_REGISTRY: SampleDataEntry[] = [
  { id: "benchmark", label: "Benchmark chip", reason: "Uses simulated benchmark values" },
  { id: "savings-goals", label: "Savings goals", reason: "Allocations are simulated" },
  { id: "pools", label: "Pools", reason: "Yield curve uses sample data" },
];
export function isSampleDataFeature(id: string): boolean {
  return SAMPLE_DATA_REGISTRY.some((e) => e.id === id);
}
export function removeSampleDataEntry(id: string): void {
  const i = SAMPLE_DATA_REGISTRY.findIndex((e) => e.id === id);
  if (i >= 0) SAMPLE_DATA_REGISTRY.splice(i, 1);
}
export const isDemoMode = (): boolean =>
  process.env.NEXT_PUBLIC_DEMO_MODE === "true" ||
  process.env.NEXT_PUBLIC_ENABLE_DEMO === "true";
export function areMoneyActionsDisabled(): boolean {
  return process.env.NODE_ENV === "production" && !isDemoMode();
}
