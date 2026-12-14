import { expect } from "@playwright/test";
import { createRoom, test } from "./room-fixture";

test("a full group lobby stays within a narrow phone viewport", async ({ roomPage }) => {
  const host = await roomPage(true);
  await host.setViewportSize({ width: 320, height: 640 });
  await host.emulateMedia({ reducedMotion: "reduce" });
  await createRoom(host, { group: true, name: "ABCDEFGHIJKLMNOPQRST" });
  for (let bot = 0; bot < 7; bot++) await host.getByRole("button", { name: "Add bot" }).click();
  await expect(host.getByText("8 of 8 players")).toBeVisible();
  const overflow = await host.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await expect(host.getByRole("button", { name: "Start match" })).toBeEnabled();
  const target = await host.getByRole("button", { name: "Copy invite" }).boundingBox();
  expect(target?.height).toBeGreaterThanOrEqual(44);
});
