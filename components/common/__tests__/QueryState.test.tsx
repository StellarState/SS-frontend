import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryState, defaultIsEmpty, errorText, type QueryLike } from "../QueryState";

function renderState<T>(query: QueryLike<T>, props: Partial<React.ComponentProps<typeof QueryState<T>>> = {}) {
  return render(
    <QueryState query={query} {...props}>
      {(data) => <div data-testid="content">{JSON.stringify(data)}</div>}
    </QueryState>,
  );
}

describe("QueryState", () => {
  describe("loading", () => {
    it("renders the default skeleton with a status announcement", () => {
      renderState({ isLoading: true });
      expect(screen.getByTestId("query-state-loading")).toHaveAttribute("aria-busy", "true");
      expect(screen.getByRole("status")).toHaveTextContent("Loading");
      expect(screen.queryByTestId("content")).not.toBeInTheDocument();
    });

    it("renders a custom loading slot", () => {
      renderState({ isLoading: true }, { loading: <p>Fetching invoices</p> });
      expect(screen.getByText("Fetching invoices")).toBeInTheDocument();
    });
  });

  describe("error", () => {
    it("announces the error and never renders a blank area", () => {
      renderState({ isError: true, error: new Error("Server unavailable") });
      const alert = screen.getByRole("alert");
      expect(alert).toHaveTextContent("We couldn't load this");
      expect(alert).toHaveTextContent("Server unavailable");
    });

    it("retries through refetch", async () => {
      const refetch = vi.fn();
      renderState({ isError: true, error: new Error("x"), refetch });
      await userEvent.click(screen.getByRole("button", { name: /try again/i }));
      expect(refetch).toHaveBeenCalledTimes(1);
    });

    it("disables retry while a refetch is in flight", () => {
      renderState({ isError: true, error: "x", isFetching: true, refetch: vi.fn() });
      expect(screen.getByTestId("query-state-retry")).toBeDisabled();
      expect(screen.getByTestId("query-state-retry")).toHaveTextContent("Retrying");
    });

    it("uses a custom title and a custom error slot", async () => {
      const refetch = vi.fn();
      const { unmount } = renderState({ isError: true, error: "x" }, { errorTitle: "Couldn't load invoices" });
      expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load invoices");
      unmount();

      renderState(
        { isError: true, error: "x", refetch },
        { error: ({ retry }) => <button onClick={retry}>Reload</button> },
      );
      await userEvent.click(screen.getByText("Reload"));
      expect(refetch).toHaveBeenCalled();
    });

    it("keeps showing stale data when a background refetch fails", () => {
      renderState({ isError: true, data: [1, 2] });
      expect(screen.getByTestId("content")).toHaveTextContent("[1,2]");
    });
  });

  describe("empty", () => {
    it("explains the next step by default", () => {
      renderState({ data: [] });
      expect(screen.getByTestId("query-state-empty")).toHaveTextContent("Nothing here yet");
    });

    it("renders configured empty content with an action", () => {
      renderState(
        { data: [] },
        {
          empty: {
            title: "No invoices yet",
            description: "Create one to get started.",
            action: <a href="/seller/publish">Create invoice</a>,
          },
        },
      );
      const empty = screen.getByTestId("query-state-empty");
      expect(empty).toHaveTextContent("No invoices yet");
      expect(empty).toHaveTextContent("Create one to get started.");
      expect(screen.getByRole("link", { name: "Create invoice" })).toBeInTheDocument();
    });

    it("renders a custom empty node and honours isEmpty", () => {
      renderState({ data: { total: 0 } }, { empty: <p>Zero</p>, isEmpty: (d) => d.total === 0 });
      expect(screen.getByText("Zero")).toBeInTheDocument();
    });
  });

  describe("success", () => {
    it("renders children with the data", () => {
      renderState({ data: [{ id: "a" }] });
      expect(screen.getByTestId("content")).toHaveTextContent('[{"id":"a"}]');
    });
  });

  describe("helpers", () => {
    it("detects empty values and infinite query pages", () => {
      expect(defaultIsEmpty(null)).toBe(true);
      expect(defaultIsEmpty([])).toBe(true);
      expect(defaultIsEmpty([1])).toBe(false);
      expect(defaultIsEmpty({ pages: [{ events: [] }] })).toBe(true);
      expect(defaultIsEmpty({ pages: [{ events: [1] }] })).toBe(false);
      expect(defaultIsEmpty({ total: 0 })).toBe(false);
    });

    it("produces readable error text", () => {
      expect(errorText(new Error("boom"))).toBe("boom");
      expect(errorText("plain")).toBe("plain");
      expect(errorText(undefined)).toMatch(/something went wrong/i);
    });
  });
});
