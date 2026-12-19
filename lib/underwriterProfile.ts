export interface UnderwriterTrackRecord {
  settled_invoices: number;
  defaulted_invoices: number;
  total_capacity: number;
  active_cover: number;
}

export function underwriterReputation(record: UnderwriterTrackRecord): number | null {
  const settled = Math.max(0, record.settled_invoices);
  const defaulted = Math.max(0, record.defaulted_invoices);
  const resolved = settled + defaulted;
  if (!Number.isFinite(resolved) || resolved === 0) return null;
  return settled / resolved * 100;
}

export function availableUnderwriterCapacity(record: UnderwriterTrackRecord): number {
  if (!Number.isFinite(record.total_capacity) || !Number.isFinite(record.active_cover)) return 0;
  return Math.max(0, record.total_capacity - record.active_cover);
}