import { expect } from "@playwright/test";
import { createRoom, joinRoom, test } from "./room-fixture";

test("an opted-in group can admit a late watcher without a player slot", async ({ roomPage }) => {
  const host = await roomPage();
  const watcher = await roomPage(true);
  const code = await createRoom(host, { group: true, spectators: true });
  await host.getByRole("button", { name: "Add bot" }).click();
  await host.getByRole("button", { name: "Start match" }).click();
  await expect(host.getByText("2 left", { exact: true })).toBeVisible();

  await joinRoom(watcher, code, "Mica");
  await expect(watcher.getByRole("heading", { name: "Watching" })).toBeVisible();
  await expect(watcher.getByText("2 left", { exact: true })).toBeVisible();
  await expect(watcher.getByLabel("Touch controls")).toHaveCount(0);
});

test("group invites reject late arrivals when spectators are disabled", async ({ roomPage }) => {
  const host = await roomPage();
  const visitor = await roomPage(true);
  const code = await createRoom(host, { group: true });
  await host.getByRole("button", { name: "Add bot" }).click();
  await host.getByRole("button", { name: "Start match" }).click();
  await joinRoom(visitor, code, "Mica");
  await expect(visitor.getByRole("alert").filter({ hasText: "A match is in progress" })).toBeVisible();
});
