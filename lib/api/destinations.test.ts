import { afterEach, describe, expect, it, vi } from "vitest";
import {
  confirmDestination,
  createDestination,
  deleteDestination,
  fetchDestinations,
  importDestinations,
  patchDestination,
} from "@/lib/api/destinations";

const VALID = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHF";
const VALID2 = "GAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWHFAAAA";

function respond(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (body === undefined ? "" : JSON.stringify(body)),
    json: async () => body,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("payout destinations API (#827)", () => {
  it("normalizes a server destination list", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        respond(200, {
          items: [
            {
              id: "d1",
              label: "Bank",
              address: VALID,
              requires_memo: true,
              memo: "42",
              confirmed: true,
              created_at: "2026-01-01T00:00:00Z",
              updated_at: "2026-02-01T00:00:00Z",
            },
          ],
        }),
      ),
    );

    const result = await fetchDestinations();
    expect(result).toEqual([
      {
        id: "d1",
        label: "Bank",
        address: VALID,
        requiresMemo: true,
        memo: "42",
        confirmed: true,
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-02-01T00:00:00Z",
      },
    ]);
  });

  it("sends the confirmation code on mutations", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      respond(200, {
        id: "d1",
        label: "Bank",
        address: VALID,
        requires_memo: false,
        confirmed: false,
        created_at: "2026-01-01T00:00:00Z",
        updated_at: "2026-01-01T00:00:00Z",
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await createDestination(
      { label: "Bank", address: VALID, requiresMemo: false },
      "123456",
    );

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/me/destinations"),
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ "X-Confirmation-Code": "123456" }),
      }),
    );
  });

  it("rejects invalid Stellar addresses before calling the API", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      createDestination({ label: "Bad", address: "not-a-key", requiresMemo: false }),
    ).rejects.toThrow(/invalid stellar address/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("patches and deletes with the confirmation header", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        respond(200, {
          id: "d1",
          label: "Main bank",
          address: VALID2,
          requires_memo: false,
          confirmed: true,
          created_at: "2026-01-01T00:00:00Z",
          updated_at: "2026-03-01T00:00:00Z",
        }),
      )
      .mockResolvedValueOnce(respond(204, undefined));
    vi.stubGlobal("fetch", fetchMock);

    const patched = await patchDestination("d1", { label: "Main bank" }, "999999");
    expect(patched.label).toBe("Main bank");
    expect(patched.updatedAt).toBe("2026-03-01T00:00:00Z");

    await deleteDestination("d1", "999999");
    expect(fetchMock).toHaveBeenLastCalledWith(
      expect.stringContaining("/me/destinations/d1"),
      expect.objectContaining({
        method: "DELETE",
        headers: { "X-Confirmation-Code": "999999" },
      }),
    );
  });

  it("confirms a destination with the second-factor code", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      respond(200, {
        id: "d1",
        label: "Bank",
        address: VALID,
        requires_memo: false,
        confirmed: true,
        created_at: "2026-01-01T00:00:00Z",
        updated_at: "2026-01-02T00:00:00Z",
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const confirmed = await confirmDestination("d1", "123456");
    expect(confirmed.confirmed).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/me/destinations/d1/confirm"),
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("drops malformed legacy entries when importing", async () => {
    const fetchMock = vi.fn().mockResolvedValue(respond(200, { items: [] }));
    vi.stubGlobal("fetch", fetchMock);

    const imported = await importDestinations([
      { label: "Good", address: VALID, requiresMemo: false },
      { label: "Bad", address: "nope", requiresMemo: false },
    ]);
    expect(imported).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const init = (fetchMock.mock.calls[0] as unknown[])[1] as { body: string };
    const body = JSON.parse(init.body) as {
      items: unknown[];
    };
    expect(body.items).toHaveLength(1);
  });
});
