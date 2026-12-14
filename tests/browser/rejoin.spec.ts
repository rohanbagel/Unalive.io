import { expect } from "@playwright/test";
import { createRoom, joinRoom, test } from "./room-fixture";

test("an invited guest can reclaim an open lobby seat after leaving", async ({ roomPage }) => {
  const host = await roomPage();
  const guest = await roomPage(true);
  const code = await createRoom(host);
  await joinRoom(guest, code, "Mica");
  await guest.getByRole("button", { name: "Ready", exact: true }).click();
  await expect(host.getByRole("button", { name: "Start match" })).toBeEnabled();

  await guest.getByRole("button", { name: "Leave room" }).click();
  await expect(host.getByText("1 of 2 players")).toBeVisible();
  await expect(host.getByRole("button", { name: "Start match" })).toBeDisabled();
  await expect(guest.getByRole("textbox", { name: /Room code or invite link/ })).toHaveValue(code);

  await guest.getByRole("button", { name: "Join room" }).click();
  await expect(guest.getByRole("button", { name: "Ready", exact: true })).toBeEnabled();
  await expect(host.getByText("2 of 2 players")).toBeVisible();
  await expect(host.getByRole("button", { name: "Start match" })).toBeDisabled();
});
