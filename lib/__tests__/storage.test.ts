import { describe, it, expect, beforeEach } from "vitest";
import { z } from "zod";
import {
  getStorageItem,
  setStorageItem,
  removeStorageItem,
  getRawStorageItem,
  setRawStorageItem,
  removeRawStorageItem,
  getJsonStorageItem,
  getBrowserStorage,
  migrateLegacyKey,
  STORAGE_KEYS,
} from "../storage";

const schema = z.object({ name: z.string(), count: z.number() });
type Payload = z.infer<typeof schema>;
const fallback: Payload = { name: "default", count: 0 };

describe("lib/storage", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("stores and reads back a validated value", () => {
    setStorageItem<Payload>(STORAGE_KEYS.currency, { name: "saved", count: 3 });
    expect(getStorageItem(STORAGE_KEYS.currency, schema, fallback)).toEqual({
      name: "saved",
      count: 3,
    });
  });

  it("returns the fallback when the key is missing", () => {
    expect(getStorageItem(STORAGE_KEYS.currency, schema, fallback)).toEqual(fallback);
  });

  it("returns the fallback for malformed JSON", () => {
    window.localStorage.setItem(STORAGE_KEYS.currency, "{not json");
    expect(getStorageItem(STORAGE_KEYS.currency, schema, fallback)).toEqual(fallback);
  });

  it("returns the fallback when the Zod schema rejects the value", () => {
    window.localStorage.setItem(
      STORAGE_KEYS.currency,
      JSON.stringify({ name: 123, count: "wrong" }),
    );
    expect(getStorageItem(STORAGE_KEYS.currency, schema, fallback)).toEqual(fallback);
  });

  it("does not crash when localStorage throws", () => {
    const original = window.localStorage;
    Object.defineProperty(window, "localStorage", {
      value: {
        getItem: () => {
          throw new Error("denied");
        },
        setItem: () => {
          throw new Error("denied");
        },
        removeItem: () => {
          throw new Error("denied");
        },
      },
      configurable: true,
    });

    expect(() => setStorageItem<Payload>(STORAGE_KEYS.currency, fallback)).not.toThrow();
    expect(getStorageItem(STORAGE_KEYS.currency, schema, fallback)).toEqual(fallback);
    expect(() => removeStorageItem(STORAGE_KEYS.currency)).not.toThrow();

    Object.defineProperty(window, "localStorage", {
      value: original,
      configurable: true,
    });
  });

  it("migrates a legacy key into the namespaced key", () => {
    window.localStorage.setItem("legacy-key", JSON.stringify({ name: "old", count: 1 }));
    const migrated = migrateLegacyKey("legacy-key", STORAGE_KEYS.preferences, schema);
    expect(migrated).toBe(true);
    expect(window.localStorage.getItem(STORAGE_KEYS.preferences)).toBe(
      JSON.stringify({ name: "old", count: 1 }),
    );
    expect(window.localStorage.getItem("legacy-key")).toBeNull();
  });

  it("does not migrate malformed legacy values", () => {
    window.localStorage.setItem("legacy-key", "{broken");
    expect(migrateLegacyKey("legacy-key", STORAGE_KEYS.preferences, schema)).toBe(false);
    expect(window.localStorage.getItem("legacy-key")).toBe("{broken");
  });

  it("raw helpers preserve existing plain-string data under legacy keys", () => {
    window.localStorage.setItem("language", "fr");
    expect(getRawStorageItem("language")).toBe("fr");
    setRawStorageItem("language", "es");
    expect(window.localStorage.getItem("language")).toBe("es");
    removeRawStorageItem("language");
    expect(getRawStorageItem("language")).toBeNull();
  });

  it("JSON helper returns the fallback for corrupt stored values", () => {
    window.localStorage.setItem("legacy-json", "{corrupt");
    expect(getJsonStorageItem("legacy-json", ["fallback"])).toEqual(["fallback"]);
    window.localStorage.setItem("legacy-json", JSON.stringify(["a", "b"]));
    expect(getJsonStorageItem("legacy-json", [])).toEqual(["a", "b"]);
    expect(getJsonStorageItem("missing-key", { ok: true })).toEqual({ ok: true });
  });

  it("raw helpers do not throw on quota / denied storage and keep a memory copy", () => {
    const original = window.localStorage;
    Object.defineProperty(window, "localStorage", {
      value: {
        getItem: () => { throw new Error("denied"); },
        setItem: () => { throw new Error("QuotaExceededError"); },
        removeItem: () => { throw new Error("denied"); },
      },
      configurable: true,
    });
    expect(() => setRawStorageItem("quota-key", "value")).not.toThrow();
    expect(getRawStorageItem("quota-key")).toBe("value");
    expect(() => removeRawStorageItem("quota-key")).not.toThrow();
    expect(getRawStorageItem("quota-key")).toBeNull();
    Object.defineProperty(window, "localStorage", { value: original, configurable: true });
  });

  it("browser storage adapter reads and writes the same keys", () => {
    const storage = getBrowserStorage();
    storage.setItem("ss:promo-dismissed:promo-1", "1");
    expect(window.localStorage.getItem("ss:promo-dismissed:promo-1")).toBe("1");
    expect(storage.getItem("ss:promo-dismissed:promo-1")).toBe("1");
    storage.removeItem("ss:promo-dismissed:promo-1");
    expect(storage.getItem("ss:promo-dismissed:promo-1")).toBeNull();
  });

  it("lists all storage keys in one place", () => {
    expect(STORAGE_KEYS.preferences).toBe("ss:1:preferences");
    expect(Object.keys(STORAGE_KEYS).length).toBeGreaterThan(5);
  });
});
