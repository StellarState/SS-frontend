import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";

import { useDestinations } from "../useDestinations";
import { DESTINATIONS_STORAGE_KEY } from "@/lib/destinations";

const VALID = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";
const OTHER = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHFAAAA";

function respond(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (body === undefined ? "" : JSON.stringify(body)),
    json: async () => body,
  };
}

function remoteDestination(overrides: Record<string, unknown> = {}) {
  return {
    id: "d1",
    label: "Bank",
    address: VALID,
    requires_memo: false,
    confirmed: false,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-02T00:00:00Z",
    ...overrides,
  };
}

describe("useDestinations (#827)", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("loads destinations from the server and reports when they last changed", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(respond(200, { items: [remoteDestination()] })),
    );
    const { result } = renderHook(() => useDestinations());
    await waitFor(() => expect(result.current.isReady).toBe(true));

    expect(result.current.destinations).toHaveLength(1);
    expect(result.current.destinations[0].updatedAt).toBe("2026-01-02T00:00:00Z");
    expect(result.current.pendingMigration).toBeNull();
  });

  it("persists an added destination as unconfirmed through the API", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(respond(200, { items: [] }))
      .mockResolvedValueOnce(respond(200, remoteDestination({ id: "d9" })));
    vi.stubGlobal("fetch", fetchMock);

    const { result } = renderHook(() => useDestinations());
    await waitFor(() => expect(result.current.isReady).toBe(true));

    await act(async () => {
      await result.current.addDestination(
        { label: "Bank", address: VALID, requiresMemo: false },
        "123456",
      );
    });

    expect(result.current.destinations).toHaveLength(1);
    expect(result.current.destinations[0].confirmed).toBe(false);
    expect(localStorage.getItem(DESTINATIONS_STORAGE_KEY)).toBeNull();
  });

  it("edits, confirms and deletes through the API", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(respond(200, { items: [remoteDestination()] }))
      .mockResolvedValueOnce(
        respond(200, remoteDestination({ id: "d1", label: "Main bank", address: OTHER })),
      )
      .mockResolvedValueOnce(respond(200, remoteDestination({ id: "d1", confirmed: true })))
      .mockResolvedValueOnce(respond(204, undefined));
    vi.stubGlobal("fetch", fetchMock);

    const { result } = renderHook(() => useDestinations());
    await waitFor(() => expect(result.current.isReady).toBe(true));

    await act(async () => {
      await result.current.editDestination("d1", { label: "Main bank", address: OTHER }, "111111");
    });
    expect(result.current.destinations[0].label).toBe("Main bank");

    await act(async () => {
      await result.current.confirmDestination("d1", "222222");
    });
    expect(result.current.destinations[0].confirmed).toBe(true);

    await act(async () => {
      await result.current.removeDestination("d1", "333333");
    });
    expect(result.current.destinations).toEqual([]);
  });

  it("offers to migrate legacy browser entries and imports them on confirmation", async () => {
    localStorage.setItem(
      DESTINATIONS_STORAGE_KEY,
      JSON.stringify([
        {
          id: "legacy-1",
          label: "Legacy bank",
          address: VALID,
          requiresMemo: false,
          confirmed: true,
          createdAt: "2025-01-01T00:00:00Z",
        },
      ]),
    );

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(respond(200, { items: [] }))
      .mockResolvedValueOnce(
        respond(200, {
          items: [remoteDestination({ id: "m1", label: "Legacy bank" })],
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const { result } = renderHook(() => useDestinations());
    await waitFor(() => expect(result.current.isReady).toBe(true));

    await waitFor(() => expect(result.current.pendingMigration).toHaveLength(1));
    expect(result.current.destinations).toHaveLength(0);

    await act(async () => {
      await result.current.migrateLocalEntries();
    });

    expect(result.current.pendingMigration).toBeNull();
    expect(result.current.destinations).toHaveLength(1);
    expect(localStorage.getItem(DESTINATIONS_STORAGE_KEY)).toBeNull();
  });

  it("discards legacy entries without uploading them", async () => {
    localStorage.setItem(
      DESTINATIONS_STORAGE_KEY,
      JSON.stringify([
        {
          id: "legacy-1",
          label: "Legacy bank",
          address: VALID,
          requiresMemo: false,
          confirmed: true,
          createdAt: "2025-01-01T00:00:00Z",
        },
      ]),
    );
    const fetchMock = vi.fn().mockResolvedValue(respond(200, { items: [] }));
    vi.stubGlobal("fetch", fetchMock);

    const { result } = renderHook(() => useDestinations());
    await waitFor(() => expect(result.current.pendingMigration).toHaveLength(1));

    act(() => result.current.dismissMigration());

    expect(result.current.pendingMigration).toBeNull();
    expect(localStorage.getItem(DESTINATIONS_STORAGE_KEY)).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("surfaces a sync error when the server is unreachable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    const { result } = renderHook(() => useDestinations());
    await waitFor(() => expect(result.current.isReady).toBe(true));

    expect(result.current.syncError).toMatch(/server/i);
  });
});
