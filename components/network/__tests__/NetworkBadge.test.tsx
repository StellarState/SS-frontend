import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { NetworkBadge } from "../NetworkBadge";

const mocks = vi.hoisted(() => ({ network: "testnet" as "testnet" | "mainnet" }));

vi.mock("@/hooks/useActiveNetwork", () => ({
  useActiveNetwork: () => ({ network: mocks.network }),
}));

describe("NetworkBadge", () => {
  it("renders testnet label and badge", () => {
    mocks.network = "testnet";
    render(<NetworkBadge />);
    const badge = screen.getByTestId("network-badge");
    expect(badge.textContent).toMatch(/testnet/i);
  });

  it("renders mainnet styling when active network is mainnet", () => {
    mocks.network = "mainnet";
    render(<NetworkBadge />);
    const badge = screen.getByTestId("network-badge");
    expect(badge.className).toContain("bg-green-500");
  });
});
