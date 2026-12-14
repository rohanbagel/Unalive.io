import { expect } from "@playwright/test";
import { createRoom, joinRoom, startDuel, test } from "./room-fixture";

test("private duel uses a single guest slot and waits for that guest", async ({ roomPage }) => {
  const host = await roomPage();
  const guest = await roomPage(true);
  const extra = await roomPage();
  const code = await createRoom(host);
  const start = host.getByRole("button", { name: "Start match" });
  await expect(start).toBeDisabled();
  await joinRoom(guest, code, "Mica");
  await expect(host.getByText("2 of 2 players")).toBeVisible();
  await expect(start).toBeDisabled();
  await joinRoom(extra, code, "Crow", false);
  await expect(extra.getByRole("alert").filter({ hasText: "Room is full" })).toBeVisible();
  await guest.getByRole("button", { name: "Ready", exact: true }).click();
  await expect(start).toBeEnabled();
});

test("both browsers see the same draw and can return to the same lobby", async ({ roomPage }) => {
  const host = await roomPage();
  const guest = await roomPage(true);
  await startDuel(host, guest);
  await host.keyboard.down("ArrowUp");
  await guest.keyboard.down("ArrowDown");
  await Promise.all([host, guest].map(page => expect(page.getByRole("heading", { name: "Draw" })).toBeVisible()));
  await host.keyboard.up("ArrowUp");
  await guest.keyboard.up("ArrowDown");

  await guest.getByRole("button", { name: "Back to lobby" }).click();
  await expect(guest.getByText("Waiting for the host to reopen the lobby.")).toBeVisible();
  await host.getByRole("button", { name: "Back to lobby" }).click();
  await expect(guest.getByRole("button", { name: "Ready", exact: true })).toBeEnabled();
  await expect(host.getByRole("button", { name: "Start match" })).toBeDisabled();
});
