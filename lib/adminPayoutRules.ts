export interface RetryAttemptLimit {
  attempt_count: number;
  max_attempts: number;
  requires_escalation: boolean;
}

export function canRetryPayout(preview: RetryAttemptLimit): boolean {
  return Number.isFinite(preview.attempt_count) &&
    Number.isFinite(preview.max_attempts) &&
    preview.attempt_count < preview.max_attempts &&
    !preview.requires_escalation;
}