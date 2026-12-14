import { expect } from "@playwright/test";
import { createRoom, joinRoom, test } from "./room-fixture";

test("an eight-human group shares the same roster and round start", async ({ roomPage }) => {
  const host = await roomPage();
  const code = await createRoom(host, { group: true });
  const guests = await Promise.all(Array.from({ length: 7 }, (_, index) => roomPage(index === 0)));
  await Promise.all(guests.map(async (guest, index) => {
    await joinRoom(guest, code, `Guest ${index + 1}`, index % 2 === 0);
    await guest.getByRole("button", { name: "Ready", exact: true }).click();
  }));
  await Promise.all([host, ...guests].map(page => expect(page.getByText("8 of 8 players")).toBeVisible()));
  await host.getByRole("button", { name: "Start match" }).click();
  await Promise.all([host, ...guests].map(page => expect(page.getByText("8 left", { exact: true })).toBeVisible()));
});
