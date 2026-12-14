import { expect } from "@playwright/test";
import { createRoom, joinRoom, test } from "./room-fixture";

test("the host can replace a guest without replacing the room code", async ({ roomPage }) => {
  const host = await roomPage();
  const guest = await roomPage(true);
  const replacement = await roomPage();
  const code = await createRoom(host);
  await joinRoom(guest, code, "Mica");
  await host.getByRole("button", { name: "Remove Mica" }).click();
  await expect(guest.getByRole("alert").filter({ hasText: "The host removed you" })).toBeVisible();
  await expect(host.getByText("1 of 2 players")).toBeVisible();
  await joinRoom(replacement, code, "Crow");
  await expect(host.getByText("Crow", { exact: true })).toBeVisible();
  await expect(host.getByText("2 of 2 players")).toBeVisible();
});
