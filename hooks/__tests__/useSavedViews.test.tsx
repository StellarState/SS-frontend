import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

import {
  useSavedViews,
  useSaveView,
  useRenameView,
  useDeleteView,
} from "../useSavedViews";

const LS_KEY = "tipz_saved_views";

function respond(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (body === undefined ? "" : JSON.stringify(body)),
    json: async () => body,
  };
}

function wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

function renderViews() {
  return renderHook(
    () => ({
      views: useSavedViews(),
      save: useSaveView(),
      rename: useRenameView(),
      remove: useDeleteView(),
    }),
    { wrapper },
  );
}

beforeEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useSavedViews account sync (#830)", () => {
  it("loads views from the account API", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        respond(200, {
          items: [
            {
              id: "v1",
              name: "Open A",
              params: "status=open",
              created_at: "2026-01-01T00:00:00Z",
              updated_at: "2026-01-02T00:00:00Z",
            },
          ],
        }),
      ),
    );

    const { result } = renderViews();
    await waitFor(() => expect(result.current.views.views).toHaveLength(1));
    expect(result.current.views.views[0].name).toBe("Open A");
    expect(result.current.views.syncError).toBeNull();
  });

  it("migrates legacy local entries onto the account", async () => {
    localStorage.setItem(
      LS_KEY,
      JSON.stringify([
        {
          id: "legacy-1",
          name: "Old device view",
          params: "status=open",
          createdAt: "2025-01-01T00:00:00Z",
        },
      ]),
    );

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(respond(200, { items: [] }))
      .mockResolvedValueOnce(
        respond(200, {
          id: "legacy-1",
          name: "Old device view",
          params: "status=open",
          created_at: "2025-01-01T00:00:00Z",
          updated_at: "2025-01-01T00:00:00Z",
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const { result } = renderViews();
    await waitFor(() => expect(result.current.views.views).toHaveLength(1));
    expect(result.current.views.views[0].name).toBe("Old device view");
    expect(JSON.parse(localStorage.getItem(LS_KEY)!)).toHaveLength(1);
    // Local-only entry was pushed to the account endpoint.
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("resolves conflicts by update time when the account copy is newer", async () => {
    localStorage.setItem(
      LS_KEY,
      JSON.stringify([
        {
          id: "v1",
          name: "Stale local name",
          params: "a=1",
          createdAt: "2026-01-01T00:00:00Z",
          updatedAt: "2026-01-01T00:00:00Z",
        },
      ]),
    );

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        respond(200, {
          items: [
            {
              id: "v1",
              name: "Server name",
              params: "a=2",
              created_at: "2026-01-01T00:00:00Z",
              updated_at: "2026-02-01T00:00:00Z",
            },
          ],
        }),
      ),
    );

    const { result } = renderViews();
    await waitFor(() => expect(result.current.views.views).toHaveLength(1));
    expect(result.current.views.views[0].name).toBe("Server name");
  });

  it("surfaces a sync error and serves the local cache when the account API is unreachable", async () => {
    localStorage.setItem(
      LS_KEY,
      JSON.stringify([
        {
          id: "v1",
          name: "Cached offline view",
          params: "a=1",
          createdAt: "2026-01-01T00:00:00Z",
          updatedAt: "2026-01-01T00:00:00Z",
        },
      ]),
    );
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));

    const { result } = renderViews();
    await waitFor(() => expect(result.current.views.syncError).toMatch(/sync/i));
    expect(result.current.views.views).toHaveLength(1);
    expect(result.current.views.views[0].name).toBe("Cached offline view");
  });

  it("saves a view through the account API", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(respond(200, { items: [] }))
      .mockImplementation((_url: string, init?: RequestInit) => {
        const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
        return Promise.resolve(
          respond(200, {
            ...body,
            created_at: "2026-01-01T00:00:00Z",
            updated_at: "2026-01-01T00:00:00Z",
          }),
        );
      });
    vi.stubGlobal("fetch", fetchMock);

    const { result } = renderViews();
    await waitFor(() => expect(result.current.views.isLoading).toBe(false));

    await act(async () => {
      await result.current.save({ name: "Open A", params: "status=open" });
    });

    await waitFor(() => expect(result.current.views.views).toHaveLength(1));
    expect(JSON.parse(localStorage.getItem(LS_KEY)!)).toHaveLength(1);
    expect((fetchMock.mock.calls[1][1] as RequestInit).method).toBe("POST");
  });
});
