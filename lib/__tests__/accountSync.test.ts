import { describe, expect, it } from "vitest";
import {
  mergeByUpdatedAt,
  pendingDeletes,
  pendingPushes,
  toTimestamp,
} from "../accountSync";

interface Entry {
  id: string;
  name: string;
  updatedAt: string;
}

const e = (id: string, name: string, updatedAt: string): Entry => ({ id, name, updatedAt });

describe("account sync helpers (#830)", () => {
  it("parses timestamps defensively", () => {
    expect(toTimestamp("2026-01-01T00:00:00Z")).toBe(Date.parse("2026-01-01T00:00:00Z"));
    expect(toTimestamp("not-a-date")).toBe(0);
    expect(toTimestamp(undefined)).toBe(0);
    expect(toTimestamp(null)).toBe(0);
  });

  it("keeps local entries the server has never seen", () => {
    const remote = [e("a", "Server A", "2026-01-02T00:00:00Z")];
    const local = [e("b", "Offline B", "2026-01-01T00:00:00Z")];
    const merged = mergeByUpdatedAt(remote, local);
    expect(merged.map((x) => x.id).sort()).toEqual(["a", "b"]);
  });

  it("resolves conflicts by update time, newest wins", () => {
    const remote = [e("a", "Server copy", "2026-01-02T00:00:00Z")];
    const older = [e("a", "Stale local", "2026-01-01T00:00:00Z")];
    const newer = [e("a", "Fresh local", "2026-01-03T00:00:00Z")];

    expect(mergeByUpdatedAt(remote, older)[0].name).toBe("Server copy");
    expect(mergeByUpdatedAt(remote, newer)[0].name).toBe("Fresh local");
  });

  it("queues only unsynced or newer local entries for push", () => {
    const remote = [
      e("a", "Same", "2026-01-02T00:00:00Z"),
      e("b", "Server newer", "2026-01-05T00:00:00Z"),
    ];
    const local = [
      e("a", "Same", "2026-01-02T00:00:00Z"),
      e("b", "Local stale", "2026-01-01T00:00:00Z"),
      e("c", "Brand new", "2026-01-04T00:00:00Z"),
      e("d", "Local newer", "2026-01-06T00:00:00Z"),
    ];

    const pending = pendingPushes(remote, local).map((x) => x.id).sort();
    expect(pending).toEqual(["c", "d"]);
  });

  it("lists server entries the local cache no longer has", () => {
    const remote = [e("a", "A", "2026-01-01T00:00:00Z"), e("b", "B", "2026-01-01T00:00:00Z")];
    const local = [e("a", "A", "2026-01-01T00:00:00Z")];
    expect(pendingDeletes(remote, local).map((x) => x.id)).toEqual(["b"]);
  });

  it("migrates legacy local entries without losing them", () => {
    const remote: Entry[] = [];
    const legacy = [e("legacy-1", "Old device", "2025-06-01T00:00:00Z")];
    const merged = mergeByUpdatedAt(remote, legacy);
    expect(merged).toHaveLength(1);
    expect(pendingPushes(remote, legacy).map((x) => x.id)).toEqual(["legacy-1"]);
  });
});
