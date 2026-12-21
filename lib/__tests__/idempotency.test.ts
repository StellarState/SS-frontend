import { describe, expect, it, vi } from "vitest";
import {
  IDEMPOTENCY_KEY_HEADER,
  IdempotentAction,
  createIdempotencyKey,
  idempotencyHeaders,
} from "@/lib/idempotency";

describe("idempotency keys (#880)", () => {
  it("generates unique UUID-shaped keys", () => {
    const a = createIdempotencyKey();
    const b = createIdempotencyKey();
    expect(a).not.toBe(b);
    expect(a).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    );
  });

  it("builds the documented header", () => {
    expect(IDEMPOTENCY_KEY_HEADER).toBe("Idempotency-Key");
    expect(idempotencyHeaders("key-1")).toEqual({ "Idempotency-Key": "key-1" });
    expect(idempotencyHeaders(undefined)).toEqual({});
  });
});

describe("IdempotentAction (#880)", () => {
  it("coalesces rapid duplicate calls into one request", async () => {
    const action = new IdempotentAction();
    let resolve!: (v: string) => void;
    const execute = vi.fn(
      () => new Promise<string>((r) => { resolve = r; }),
    );

    const first = action.run("invest:inv-1:100", execute);
    const second = action.run("invest:inv-1:100", execute);
    const third = action.run("invest:inv-1:100", execute);

    expect(execute).toHaveBeenCalledTimes(1);
    expect(action.isPending).toBe(true);

    resolve("done");
    await expect(first).resolves.toBe("done");
    await expect(second).resolves.toBe("done");
    await expect(third).resolves.toBe("done");
    expect(action.isPending).toBe(false);
  });

  it("reuses the same key when the same intent is retried after failure", async () => {
    const action = new IdempotentAction();
    const keys: string[] = [];
    const execute = vi.fn(async (key: string) => {
      keys.push(key);
      if (keys.length === 1) throw new Error("network down");
      return "ok";
    });

    await expect(action.run("claim:inv-1", execute)).rejects.toThrow("network down");
    // Guard released so controls recover, key retained for the retry.
    expect(action.isPending).toBe(false);

    await expect(action.run("claim:inv-1", execute)).resolves.toBe("ok");
    expect(keys).toHaveLength(2);
    expect(keys[1]).toBe(keys[0]);
  });

  it("uses a fresh key for a new intent after success", async () => {
    const action = new IdempotentAction();
    const keys: string[] = [];
    const execute = vi.fn(async (key: string) => {
      keys.push(key);
      return "ok";
    });

    await action.run("settle:inv-1", execute);
    await action.run("settle:inv-1", execute);

    expect(keys).toHaveLength(2);
    expect(keys[1]).not.toBe(keys[0]);
  });

  it("uses a fresh key when the payload changes after a failure", async () => {
    const action = new IdempotentAction();
    const keys: string[] = [];
    const execute = vi.fn(async (key: string) => {
      keys.push(key);
      if (keys.length === 1) throw new Error("failed");
      return "ok";
    });

    await expect(action.run("invest:inv-1:100", execute)).rejects.toThrow("failed");
    await action.run("invest:inv-1:200", execute);

    expect(keys[1]).not.toBe(keys[0]);
  });
});
