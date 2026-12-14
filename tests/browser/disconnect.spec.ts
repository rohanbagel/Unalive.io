import { expect } from "@playwright/test";
import { createRoom, joinRoom, startDuel, test } from "./room-fixture";

test("closing the host tab ends the room in the guest browser", async ({ roomPage }) => {
  const host = await roomPage();
  const guest = await roomPage(true);
  await startDuel(host, guest);
  await host.context().close();
  await expect(guest.getByRole("heading", { name: "Room closed" })).toBeVisible();
});

test("leaving a duel awards the remaining player a forfeit win", async ({ roomPage }) => {
  const host = await roomPage();
  const guest = await roomPage(true);
  await startDuel(host, guest);
  await guest.getByRole("button", { name: "Leave", exact: true }).click();
  await guest.getByRole("dialog").getByRole("button", { name: "Leave match" }).click();
  await expect(host.getByRole("heading", { name: "You won" })).toBeVisible();
  await expect(host.getByText("The match ended when the last opponent left.")).toBeVisible();
});

test("canceling the host's close confirmation keeps the guest in the lobby", async ({ roomPage }) => {
  const host = await roomPage();
  const guest = await roomPage();
  const code = await createRoom(host);
  await joinRoom(guest, code, "Mica");
  await expect(guest.getByRole("heading", { name: "Private 1v1" })).toBeVisible();
  await host.getByRole("button", { name: "Close room" }).click();
  await host.getByRole("dialog").getByRole("button", { name: "Stay" }).click();
  await expect(guest.getByRole("button", { name: "Ready", exact: true })).toBeEnabled();
  await host.getByRole("button", { name: "Close room" }).click();
  await host.getByRole("dialog").getByRole("button", { name: "Close room" }).click();
  await expect(guest.getByRole("heading", { name: "Room closed" })).toBeVisible();
});
