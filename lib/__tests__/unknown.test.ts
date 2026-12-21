import { describe, expect, it } from "vitest";
import {
  arrayField,
  asRecord,
  booleanField,
  enumField,
  errorMessage,
  firstDefined,
  isRecord,
  nullableNumberField,
  nullableStringField,
  numberField,
  optionalBooleanField,
  optionalNumberField,
  optionalStringField,
  recordField,
  stringField,
} from "@/lib/unknown";

describe("unknown narrowing helpers (#854)", () => {
  it("recognises records and rejects arrays, null and primitives", () => {
    expect(isRecord({ a: 1 })).toBe(true);
    expect(isRecord([1, 2])).toBe(false);
    expect(isRecord(null)).toBe(false);
    expect(isRecord("nope")).toBe(false);
    expect(asRecord(null)).toEqual({});
    expect(asRecord([1])).toEqual({});
    expect(asRecord({ a: 1 })).toEqual({ a: 1 });
  });

  it("firstDefined skips null and undefined alias spellings", () => {
    const raw = { snake_case: null, camelCase: "value" };
    expect(firstDefined(raw, ["snake_case", "camelCase"])).toBe("value");
    expect(firstDefined(raw, ["missing"])).toBeUndefined();
    // Falsy-but-present values are kept, matching ?? semantics.
    expect(firstDefined({ a: 0, b: 1 }, ["a", "b"])).toBe(0);
    expect(firstDefined({ a: false, b: true }, ["a", "b"])).toBe(false);
  });

  it("stringField validates type and stringifies numbers", () => {
    expect(stringField({ id: "inv-1" }, ["id"])).toBe("inv-1");
    expect(stringField({ id: 42 }, ["id"])).toBe("42");
    expect(stringField({ id: { nested: true } }, ["id"], "fallback")).toBe(
      "fallback",
    );
    expect(stringField({}, ["id"])).toBe("");
    expect(nullableStringField({}, ["id"])).toBeNull();
    expect(nullableStringField({ id: "" }, ["id"])).toBe("");
    expect(optionalStringField({ id: true }, ["id"])).toBeUndefined();
  });

  it("numberField parses numeric strings and rejects junk", () => {
    expect(numberField({ amount: 12.5 }, ["amount"])).toBe(12.5);
    expect(numberField({ amount: "12.5" }, ["amount"])).toBe(12.5);
    expect(numberField({ amount: "lots" }, ["amount"], 7)).toBe(7);
    expect(numberField({ amount: Number.NaN }, ["amount"], 7)).toBe(7);
    expect(numberField({ amount: true }, ["amount"], 7)).toBe(7);
    expect(numberField({ amount: null, other: 3 }, ["amount", "other"])).toBe(3);
    expect(nullableNumberField({}, ["amount"])).toBeNull();
    expect(nullableNumberField({ amount: "x" }, ["amount"])).toBeNull();
    expect(optionalNumberField({ amount: 0 }, ["amount"])).toBe(0);
  });

  it("booleanField only honours booleans and true/false strings", () => {
    expect(booleanField({ read: true }, ["read"])).toBe(true);
    expect(booleanField({ read: "true" }, ["read"])).toBe(true);
    expect(booleanField({ read: "false" }, ["read"], true)).toBe(false);
    expect(booleanField({ read: 1 }, ["read"])).toBe(false);
    expect(optionalBooleanField({}, ["read"])).toBeUndefined();
    expect(optionalBooleanField({ read: "yes" }, ["read"])).toBeUndefined();
  });

  it("arrayField and recordField return empty shapes for wrong types", () => {
    expect(arrayField({ items: [1, 2] }, ["items"])).toEqual([1, 2]);
    expect(arrayField({ items: "nope" }, ["items"])).toEqual([]);
    expect(recordField({ stats: { total: 1 } }, ["stats"])).toEqual({
      total: 1,
    });
    expect(recordField({ stats: [1] }, ["stats"])).toBeNull();
  });

  it("enumField narrows to the allowed union or falls back", () => {
    const statuses = ["pending", "approved"] as const;
    expect(enumField({ status: "approved" }, ["status"], statuses, "pending")).toBe(
      "approved",
    );
    expect(enumField({ status: "bogus" }, ["status"], statuses, "pending")).toBe(
      "pending",
    );
    expect(enumField({ status: 3 }, ["status"], statuses, "pending")).toBe(
      "pending",
    );
  });

  it("errorMessage reads Error, string and record shapes", () => {
    expect(errorMessage(new Error("boom"), "fallback")).toBe("boom");
    expect(errorMessage("boom", "fallback")).toBe("boom");
    expect(errorMessage({ message: "boom" }, "fallback")).toBe("boom");
    expect(errorMessage({ error: "boom" }, "fallback")).toBe("boom");
    expect(errorMessage(null, "fallback")).toBe("fallback");
    expect(errorMessage(new Error(""), "fallback")).toBe("fallback");
  });
});
