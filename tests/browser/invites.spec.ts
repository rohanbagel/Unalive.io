import { expect } from "@playwright/test";
import { createRoom, test } from "./room-fixture";

test("an invalid invite focuses the code field and preserves the name", async ({ roomPage }) => {
  const page = await roomPage(true);
  await page.goto("/?room=INVALID");
  const code = page.getByRole("textbox", { name: /Room code or invite link/ });
  const name = page.getByRole("textbox", { name: /Name/ });
  await name.fill("Mica");
  await page.getByRole("button", { name: "Join room", exact: true }).click();
  await expect(code).toBeFocused();
  await expect(name).toHaveValue("Mica");
  await expect(page.getByRole("alert").filter({ hasText: "Enter the eight-character" })).toBeVisible();
});

test("a copy failure exposes a selectable link that works in another browser", async ({ roomPage }) => {
  const host = await roomPage();
  const guest = await roomPage(true);
  await host.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("Denied")) } });
  });
  const code = await createRoom(host);
  await host.getByRole("button", { name: "Copy invite" }).click();
  const invite = host.getByRole("textbox", { name: "Copy this invite link" });
  await expect(invite).toBeFocused();
  await guest.goto(await invite.inputValue());
  await expect(guest.getByRole("textbox", { name: /Room code or invite link/ })).toHaveValue(code);
});

test("refreshing a manual join keeps the code and the guest's typed name", async ({ roomPage }) => {
  const host = await roomPage();
  const guest = await roomPage(true);
  const code = await createRoom(host);
  await guest.goto("/");
  await guest.getByRole("button", { name: "Join room" }).click();
  await guest.getByRole("textbox", { name: /Name/ }).fill("Mica");
  await guest.getByRole("textbox", { name: /Room code or invite link/ }).fill(code.toLowerCase());
  await guest.getByRole("button", { name: "Join room" }).click();
  await expect(guest.getByRole("heading", { name: "Private 1v1" })).toBeVisible();
  await guest.reload();
  await expect(guest.getByRole("textbox", { name: /Room code or invite link/ })).toHaveValue(code);
  await expect(guest.getByRole("textbox", { name: /Name/ })).toHaveValue("Mica");
});
