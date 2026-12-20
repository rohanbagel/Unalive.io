import { expect } from "@playwright/test";
import { createRoom, joinRoom, test } from "./room-fixture";
import { addressedFrames, captureMessages } from "./wire";

test("hidden rooms send private positions per guest and reveal a common court", async ({ roomPage }) => {
  const host = await roomPage();
  const first = await roomPage(true);
  const second = await roomPage();
  const spectator = await roomPage(true);
  await captureMessages(host);
  const code = await createRoom(host, { group: true, spectators: true, hidePositions: true });
  await Promise.all([joinRoom(first, code, "Mica"), joinRoom(second, code, "Ash")]);
  for (const guest of [first, second]) {
    await expect(guest.getByText("Opponent positions stay hidden until the volley.")).toBeVisible();
    await guest.getByRole("button", { name: "Ready", exact: true }).click();
  }
  await host.getByRole("button", { name: "Start match" }).click();
  await Promise.all([host, first, second].map(page => expect(page.getByRole("img", { name: "Arena. Opponent positions are hidden." })).toBeVisible()));
  await joinRoom(spectator, code, "Watcher");
  await expect(spectator.getByRole("heading", { name: "Watching" })).toBeVisible();

  await expect.poll(async () => {
    const frames = await addressedFrames(host);
    return [1, 2, null].every(viewer => frames.some(packet => packet.viewer === viewer && packet.message.view.phase === "reveal"));
  }).toBe(true);

  const frames = (await addressedFrames(host)).filter(packet => packet.message.view.round === 1);
  for (const viewer of [1, 2, null]) {
    const before = frames.filter(packet => packet.viewer === viewer && ["aiming", "locked"].includes(packet.message.view.phase));
    expect(before.length).toBeGreaterThan(0);
    for (const { message } of before) {
      expect(message.view.positionsHidden).toBe(true);
      expect(message.view.fighters.filter(fighter => fighter.position).map(fighter => fighter.id)).toEqual(viewer === null ? [] : [viewer]);
      expect(message.view.volley).toBeNull();
    }
  }
  const revealed = frames.filter(packet => packet.message.view.phase === "reveal");
  expect(revealed.every(packet => packet.message.view.fighters.every(fighter => fighter.position))).toBe(true);
  expect(revealed.find(packet => packet.viewer === 1)?.message.view.fighters).toEqual(revealed.find(packet => packet.viewer === null)?.message.view.fighters);
});

test("hidden practice applies the same rule without joining a room", async ({ roomPage }) => {
  const page = await roomPage(true);
  await page.goto("/");
  await page.getByRole("button", { name: "Play bots" }).click();
  const option = page.getByRole("checkbox", { name: "Hide opponent positions until the volley" });
  await expect(option).not.toBeChecked();
  await option.check();
  await page.getByRole("button", { name: "Start match" }).click();
  await expect(page.getByRole("img", { name: "Arena. Opponent positions are hidden." })).toBeVisible();
  await expect(page.getByText("4 left", { exact: true })).toBeVisible();
});
