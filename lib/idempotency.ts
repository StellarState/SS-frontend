/**
 * Duplicate-submission protection for money-moving actions (#880).
 *
 * Contract (see docs/IDEMPOTENCY.md): every invest / pay / settle / claim
 * request carries an `Idempotency-Key` header. One key is generated per
 * user intent, the same key is reused when that intent is retried after a
 * failure, and a fresh key is generated once the intent succeeds (or its
 * payload changes), so the backend can safely deduplicate retries without
 * ever merging two distinct payments.
 */

export const IDEMPOTENCY_KEY_HEADER = "Idempotency-Key";

/** Generate a fresh idempotency key (UUID v4 where the platform allows). */
export function createIdempotencyKey(): string {
  const cryptoObj = globalThis.crypto;
  if (cryptoObj && typeof cryptoObj.randomUUID === "function") {
    return cryptoObj.randomUUID();
  }
  // Fallback for older runtimes without crypto.randomUUID.
  const bytes = new Uint8Array(16);
  if (cryptoObj && typeof cryptoObj.getRandomValues === "function") {
    cryptoObj.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Header bag carrying the key, ready to spread into a fetch init. */
export function idempotencyHeaders(
  key: string | null | undefined,
): Record<string, string> {
  return key ? { [IDEMPOTENCY_KEY_HEADER]: key } : {};
}

/**
 * Guards one money-moving action against duplicate submission.
 *
 * - Rapid clicks while a request is in flight coalesce onto that single
 *   request instead of sending another one (the disabled button alone is
 *   not enough: state updates are async, so a second click can land
 *   before the control re-renders as disabled).
 * - A retry of the same intent (same fingerprint) after a failure reuses
 *   the original key, so the backend can return the original result if
 *   the first attempt actually went through.
 * - After success, or when the payload changes, the next call is a new
 *   intent and gets a fresh key.
 * - After a failure the guard is released, so controls recover and the
 *   user can retry.
 */
export class IdempotentAction {
  private key: string | null = null;
  private fingerprint: string | null = null;
  private pending: Promise<unknown> | null = null;

  get isPending(): boolean {
    return this.pending !== null;
  }

  /** Key of the current (or last failed) intent, for diagnostics/tests. */
  get currentKey(): string | null {
    return this.key;
  }

  run<T>(
    fingerprint: string,
    execute: (idempotencyKey: string) => Promise<T>,
  ): Promise<T> {
    if (this.pending) {
      // Duplicate click / retry while in flight: one request only.
      return this.pending as Promise<T>;
    }
    if (!this.key || this.fingerprint !== fingerprint) {
      this.key = createIdempotencyKey();
      this.fingerprint = fingerprint;
    }
    const key = this.key;
    const promise = (async () => execute(key))()
      .then((result) => {
        // Intent completed: the next call is a new intent, new key.
        if (this.key === key) {
          this.key = null;
          this.fingerprint = null;
        }
        return result;
      })
      .finally(() => {
        // Success or failure, the guard releases so controls recover.
        // On failure key+fingerprint are kept for the retry.
        if (this.pending === promise) {
          this.pending = null;
        }
      });
    this.pending = promise;
    return promise;
  }
}
