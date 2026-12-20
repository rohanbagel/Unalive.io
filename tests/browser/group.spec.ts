import { expect } from "@playwright/test";
import { court } from "../../src/game/arena";
import { createRoom, joinRoom, test } from "./room-fixture";
import { captureMessages, roomMessages } from "./wire";

test("an eight-human group shares the same roster and round start", async ({ roomPage }) => {
  const host = await roomPage();
  await captureMessages(host);
  const code = await createRoom(host, { group: true });
  const guests = await Promise.all(Array.from({ length: 7 }, (_, index) => roomPage(index === 0)));
  await Promise.all(guests.map(async (guest, index) => {
    await joinRoom(guest, code, `Guest ${index + 1}`, index % 2 === 0);
    await guest.getByRole("button", { name: "Ready", exact: true }).click();
  }));
  await Promise.all([host, ...guests].map(page => expect(page.getByText("8 of 8 players")).toBeVisible()));
  await host.getByRole("button", { name: "Start match" }).click();
  const pages = [host, ...guests];
  await Promise.all(pages.map(page => expect(page.getByText("8 left", { exact: true })).toBeVisible()));

  const first = (await roomMessages(host)).find(message => message.type === "frame" && message.view.phase === "aiming");
  expect(first?.type).toBe("frame");
  if (first?.type !== "frame") throw new Error("No starting positions were sent.");
  const { fighters } = first.view;
  await Promise.all(pages.map(async (page, index) => {
    const name = index === 0 ? "Rook" : `Guest ${index}`;
    const slot = fighters.findIndex(fighter => fighter.name === name);
    expect(slot).toBeGreaterThanOrEqual(0);
    const target = fighters[(slot + 1) % fighters.length].position;
    if (!target) throw new Error("A visible room must show all starting positions.");
    const box = await page.locator("canvas").boundingBox();
    if (!box) throw new Error("Arena is missing.");
    await page.mouse.move(box.x + box.width * target.x / court.width, box.y + box.height * target.y / court.height);
  }));
  await Promise.all(pages.map(page => expect(page.getByRole("heading", { name: "Draw" })).toBeVisible()));
});
