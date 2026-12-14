import { expect } from "@playwright/test";
import { createRoom, joinRoom, test } from "./room-fixture";

test("simultaneous rooms keep separate guest rosters", async ({ roomPage }) => {
  const firstHost = await roomPage();
  const secondHost = await roomPage();
  const guest = await roomPage(true);
  const [firstCode, secondCode] = await Promise.all([
    createRoom(firstHost, { name: "Rook" }), createRoom(secondHost, { group: true, name: "Ash" }),
  ]);
  expect(firstCode).not.toBe(secondCode);
  await joinRoom(guest, secondCode, "Mica");
  await expect(secondHost.getByText("Mica", { exact: true })).toBeVisible();
  await expect(firstHost.getByText("Mica", { exact: true })).toHaveCount(0);
  await expect(firstHost.getByText("1 of 2 players")).toBeVisible();
});
