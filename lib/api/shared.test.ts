import { afterEach, describe, expect, it, vi } from "vitest";
import { toast } from "sonner";
import {
  API_BASE,
  ApiError,
  ApiTimeoutError,
  DEFAULT_REQUEST_TIMEOUT_MS,
  apiClient,
  isCancelledError,
  isTimeoutError,
} from "@/lib/api/shared";
import { extractApiErrorMessage, notifyApiError } from "@/lib/apiErrors";

function respond(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (body === undefined ? "" : JSON.stringify(body)),
    json: async () => body,
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("shared HTTP client (#862)", () => {
  it("resolves paths against API_BASE, applies auth headers, and parses JSON", async () => {
    const fetchMock = vi.fn().mockResolvedValue(respond(200, { ok: true, id: "inv-1" }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await apiClient.post<{ ok: boolean; id: string }>(
      "/invoices",
      { title: "Test" },
      { token: "jwt-token-123" },
    );

    expect(result).toEqual({ ok: true, id: "inv-1" });
    expect(fetchMock).toHaveBeenCalledWith(
      `${API_BASE}/invoices`,
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          Authorization: "Bearer jwt-token-123",
          "Content-Type": "application/json",
        }),
        body: JSON.stringify({ title: "Test" }),
      }),
    );
  });

  it("maps HTTP error responses to ApiError with extracted message", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        respond(422, { error: { message: "Amount exceeds cap", code: "CAP_EXCEEDED" } }),
      ),
    );

    await expect(apiClient.get("/invoices/1")).rejects.toMatchObject({
      name: "ApiError",
      status: 422,
      message: "Amount exceeds cap",
      code: "CAP_EXCEEDED",
    });

    try {
      await apiClient.get("/invoices/1");
    } catch (error) {
      expect(error).toBeInstanceOf(ApiError);
    }
  });

  it("maps network failures to ApiError", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new TypeError("Failed to fetch")),
    );

    await expect(apiClient.get("/invoices")).rejects.toBeInstanceOf(ApiError);
  });
});

describe("timeouts and cancellation (#861)", () => {
  it("documents a positive default timeout limit", () => {
    expect(DEFAULT_REQUEST_TIMEOUT_MS).toBe(15_000);
  });

  it("times out slow requests with ApiTimeoutError and a distinct message", async () => {
    vi.useFakeTimers();

    const fetchMock = vi.fn().mockImplementation(
      (_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            const err = new Error("Aborted");
            err.name = "AbortError";
            reject(err);
          });
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const promise = apiClient.get("/invoices", { timeoutMs: 250 });
    const assertion = expect(promise).rejects.toBeInstanceOf(ApiTimeoutError);

    await vi.advanceTimersByTimeAsync(250);
    await assertion;

    try {
      const p2 = apiClient.get("/invoices", { timeoutMs: 250 });
      const catchPromise = p2.catch((e) => e);
      await vi.advanceTimersByTimeAsync(250);
      const err = await catchPromise;
      expect(err).toBeInstanceOf(ApiError);
      expect(isTimeoutError(err)).toBe(true);
      expect(extractApiErrorMessage(err)).toMatch(/timed out/i);
    } finally {
      vi.useRealTimers();
    }
  });

  it("forwards caller AbortSignal and throws AbortError when cancelled", async () => {
    const controller = new AbortController();

    const fetchMock = vi.fn().mockImplementation(
      (_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            const err = new Error("The operation was aborted.");
            err.name = "AbortError";
            reject(err);
          });
        }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const promise = apiClient.get("/invoices", { signal: controller.signal });
    controller.abort();

    try {
      await promise;
      expect.unreachable("Expected request to reject on abort");
    } catch (error) {
      expect(isCancelledError(error)).toBe(true);
      expect(isTimeoutError(error)).toBe(false);
    }
  });

  it("does not show an error toast for cancelled requests", () => {
    const toastSpy = vi.spyOn(toast, "error").mockImplementation(() => "");

    const abortErr = new Error("The operation was aborted.");
    abortErr.name = "AbortError";

    expect(notifyApiError(abortErr)).toBe("");
    expect(toastSpy).not.toHaveBeenCalled();

    const timeoutErr = new ApiTimeoutError(15_000);
    const msg = notifyApiError(timeoutErr);
    expect(msg).toMatch(/timed out/i);
    expect(toastSpy).toHaveBeenCalledWith(msg, expect.any(Object));
  });
});
