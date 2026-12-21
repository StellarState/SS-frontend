import { expect, test } from "@playwright/test";
import { installMswPlaywright } from "../mocks/playwright";
import {
  installFreighterMock,
  updateFreighterMock,
} from "./helpers/freighter-mock";

test.describe("Wallet connection failure modes (issue #869)", () => {
  test("missing Freighter extension shows install prompt", async ({ page }) => {
    await installMswPlaywright(page);
    await installFreighterMock(page, { installed: false });

    await page.goto("/marketplace", { waitUntil: "domcontentloaded" });
    await page.getByTestId("connect-wallet-button").click();

    await expect(page.getByTestId("connect-wallet-modal")).toBeVisible();
    await expect(page.getByTestId("wallet-not-installed-freighter")).toHaveText(
      /extension not detected/i,
    );
    await expect(page.getByTestId("wallet-install-freighter")).toHaveAttribute(
      "href",
      "https://www.freighter.app/",
    );
  });

  test("rejected connection shows a clear error and allows retry without reloading", async ({
    page,
  }) => {
    await installMswPlaywright(page);
    await installFreighterMock(page, { installed: true, rejectAccess: true });

    await page.goto("/marketplace", { waitUntil: "domcontentloaded" });
    await page.getByTestId("connect-wallet-button").click();

    await page.getByTestId("wallet-option-freighter").click();
    await expect(page.getByTestId("connect-wallet-error")).toHaveText(
      /connection request was declined/i,
    );

    // Retry after granting access without reloading the page.
    await updateFreighterMock(page, { rejectAccess: false });
    await page.getByTestId("wallet-option-freighter").click();

    await expect(page.getByTestId("connect-wallet-modal")).toBeHidden();
    await expect(page.getByTestId("connect-wallet-button")).toBeHidden();
  });

  test("rejected signature on auth challenge shows error and allows retry without reloading", async ({
    page,
  }) => {
    await installMswPlaywright(page);
    await installFreighterMock(page, {
      installed: true,
      connected: true,
      rejectSign: true,
    });

    await page.goto("/connect-wallet", { waitUntil: "domcontentloaded" });

    const connectBtn = page.getByRole("button", { name: /connect wallet/i });
    await connectBtn.click();

    await expect(page.getByText(/connection cancelled/i)).toBeVisible();
    await expect(connectBtn).toBeEnabled();

    // Retry signature without reloading the page.
    await updateFreighterMock(page, { rejectSign: false });
    await connectBtn.click();

    await expect(page).toHaveURL(/\/marketplace/);
  });

  test("wrong network shows mismatch banner and guards transaction actions", async ({
    page,
  }) => {
    await installMswPlaywright(page);
    await installFreighterMock(page, {
      installed: true,
      connected: true,
      network: "PUBLIC",
    });

    await page.goto("/marketplace", { waitUntil: "domcontentloaded" });
    await page.getByTestId("connect-wallet-button").click();
    await page.getByTestId("wallet-option-freighter").click();

    await expect(page.getByTestId("network-mismatch-banner")).toBeVisible();
    await expect(page.getByTestId("network-mismatch-message")).toContainText(
      /mainnet/i,
    );
    await expect(page.getByTestId("network-mismatch-message")).toContainText(
      /testnet/i,
    );

    await page.goto("/invoices/inv-100", { waitUntil: "domcontentloaded" });
    await expect(page.getByTestId("invest-button")).toBeDisabled();
  });

  test("disconnect mid-flow clears session and allows reconnecting without reloading", async ({
    page,
  }) => {
    await installMswPlaywright(page);
    await installFreighterMock(page, {
      installed: true,
      connected: true,
      network: "TESTNET",
    });

    await page.goto("/marketplace", { waitUntil: "domcontentloaded" });
    await page.getByTestId("connect-wallet-button").click();
    await page.getByTestId("wallet-option-freighter").click();

    await expect(page.getByTestId("connect-wallet-button")).toBeHidden();

    // Simulate wallet disconnecting mid-flow before signing an auth challenge.
    await updateFreighterMock(page, { connected: false });
    await page.getByRole("button", { name: /gtest/i }).click();
    await page.getByRole("menuitem", { name: /disconnect/i }).click();

    await expect(page.getByTestId("connect-wallet-button")).toBeVisible();

    // Reconnect without reloading.
    await updateFreighterMock(page, { connected: true });
    await page.getByTestId("connect-wallet-button").click();
    await page.getByTestId("wallet-option-freighter").click();

    await expect(page.getByTestId("connect-wallet-button")).toBeHidden();
  });
});
