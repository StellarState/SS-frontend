export const SCREENING_REVIEW_WARNING_HOURS = 48;

export function screeningQueueAgeHours(checkedAt: string, now: number = Date.now()): number | null {
  const checked = Date.parse(checkedAt);
  if (!Number.isFinite(checked)) return null;
  return Math.max(0, (now - checked) / (60 * 60 * 1000));
}

export function screeningIsOverdue(checkedAt: string, now: number = Date.now()): boolean {
  const age = screeningQueueAgeHours(checkedAt, now);
  return age !== null && age > SCREENING_REVIEW_WARNING_HOURS;
}

export function maskScreeningReference(reference: string): string {
  const visible = reference.slice(-4);
  return `${"•".repeat(Math.max(4, Math.min(12, reference.length - visible.length)))}${visible}`;
}

export function hasReviewRationale(note: string): boolean {
  return note.trim().length >= 5;
}

export function disputeOverSla(openedAt: string, slaHours: number, now: number = Date.now()): boolean {
  const opened = Date.parse(openedAt);
  return Number.isFinite(opened) && Number.isFinite(slaHours) && now - opened > slaHours * 60 * 60 * 1000;
}