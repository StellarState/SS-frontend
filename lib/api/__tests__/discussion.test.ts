import { afterEach, describe, expect, it, vi } from "vitest";
import {
  addDiscussionComment,
  createDiscussionThread,
  deleteDiscussionComment,
  editDiscussionComment,
  fetchInvoiceDiscussions,
  reportDiscussionComment,
  setDiscussionResolved,
} from "@/lib/api/discussion";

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

describe("discussion API (#829)", () => {
  it("normalizes threads and comments from the server", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        respond(200, {
          items: [
            {
              id: "th-1",
              invoice_id: "inv-1",
              title: "Terms",
              author_address: "GAUTHOR",
              is_resolved: true,
              resolved_at: "2026-01-02T00:00:00Z",
              resolved_by: "GISSUER",
              created_at: "2026-01-01T00:00:00Z",
              comments: [
                {
                  id: "cm-1",
                  thread_id: "th-1",
                  invoice_id: "inv-1",
                  author_address: "GAUTHOR",
                  is_issuer: false,
                  content: "Question?",
                  created_at: "2026-01-01T00:00:00Z",
                  is_reported: true,
                  moderation_status: "pending_review",
                  report_reason: "spam",
                },
              ],
            },
          ],
        }),
      ),
    );

    const threads = await fetchInvoiceDiscussions("inv-1");
    expect(threads).toHaveLength(1);
    expect(threads[0]).toMatchObject({
      id: "th-1",
      title: "Terms",
      isResolved: true,
      resolvedBy: "GISSUER",
    });
    expect(threads[0].comments[0]).toMatchObject({
      id: "cm-1",
      moderationStatus: "pending_review",
      reportReason: "spam",
    });
  });

  it("posts threads and replies", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        respond(200, {
          id: "th-9",
          invoice_id: "inv-1",
          title: "New",
          author_address: "GAUTHOR",
          created_at: "2026-01-01T00:00:00Z",
          comments: [],
        }),
      )
      .mockResolvedValueOnce(
        respond(200, {
          id: "cm-9",
          thread_id: "th-9",
          invoice_id: "inv-1",
          author_address: "GREPLIER",
          content: "Answer",
          created_at: "2026-01-01T00:00:00Z",
          moderation_status: "approved",
        }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const thread = await createDiscussionThread("inv-1", {
      title: "New",
      content: "Question",
    });
    expect(thread.id).toBe("th-9");

    const comment = await addDiscussionComment("inv-1", "th-9", "Answer");
    expect(comment.content).toBe("Answer");

    const [threadCall, commentCall] = fetchMock.mock.calls as unknown[][];
    expect((threadCall[1] as RequestInit).method).toBe("POST");
    expect(JSON.parse((commentCall[1] as RequestInit).body as string)).toEqual({
      content: "Answer",
    });
  });

  it("surfaces 403 when a non-author tries to edit or delete", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(respond(403, {})));

    await expect(
      editDiscussionComment("inv-1", "th-1", "cm-1", "nope"),
    ).rejects.toThrow(/author/i);
    await expect(deleteDiscussionComment("inv-1", "th-1", "cm-1")).rejects.toThrow(/author/i);
  });

  it("resolves threads and reports comments", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        respond(200, {
          id: "th-1",
          invoice_id: "inv-1",
          title: "T",
          author_address: "GAUTHOR",
          is_resolved: true,
          created_at: "2026-01-01T00:00:00Z",
          comments: [],
        }),
      )
      .mockResolvedValueOnce(respond(204, undefined));
    vi.stubGlobal("fetch", fetchMock);

    const resolved = await setDiscussionResolved("inv-1", "th-1", true);
    expect(resolved.isResolved).toBe(true);

    await reportDiscussionComment("inv-1", "th-1", "cm-1", "spam");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][0]).toContain("/report");
  });
});
