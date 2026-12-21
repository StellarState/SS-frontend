import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { EmptyWatchlist } from "../EmptyWatchlist";

describe("EmptyWatchlist (#887)", () => {
  it("renders empty state copy and marketplace link", () => {
    render(<EmptyWatchlist />);
    expect(screen.getByTestId("watchlist-empty-state")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /no watched invoices yet/i })).toBeInTheDocument();
    const link = screen.getByRole("link", { name: /browse marketplace/i });
    expect(link).toHaveAttribute("href", "/marketplace");
  });
});
