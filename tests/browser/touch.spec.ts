import { expect } from "@playwright/test";
import { startDuel, test } from "./room-fixture";
import { captureMessages, roomMessages } from "./wire";

test("a mobile guest can move and choose an aim simultaneously without transmitting that aim early", async ({ roomPage }) => {
  const host = await roomPage();
  const guest = await roomPage(true);
  await captureMessages(host);
  await captureMessages(guest);
  await startDuel(host, guest);

  const touch = await guest.context().newCDPSession(guest);
  const [move, aim] = await guest.locator(".stick-zone").evaluateAll(zones => zones.map((zone, index) => {
    const rect = zone.getBoundingClientRect();
    return { x: Math.round(rect.x + rect.width / 2), y: Math.round(rect.y + rect.height / 2), id: index + 1 };
  }));
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [move, aim] });
  await touch.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ ...move, x: move.x + 20 }, { ...aim, y: aim.y + 20 }] });
  await expect.poll(async () => (await roomMessages(guest)).some(message => message.type === "move" && message.direction.x > 0.5)).toBe(true);
  const during = await roomMessages(guest);
  expect(during.some(message => message.type === "aim")).toBe(false);
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect.poll(async () => (await roomMessages(guest)).some(message => message.type === "aim" && message.angle !== null && message.angle > 1.3)).toBe(true);
  expect((await roomMessages(guest)).filter(message => message.type === "aim")).toHaveLength(1);
  const frames = (await roomMessages(host)).filter(message => message.type === "frame").filter(frame => frame.view.phase === "aiming");
  expect(frames.length).toBeGreaterThan(0);
  expect(frames.every(frame => !frame.view.volley && frame.view.fighters.every(fighter => !("aim" in fighter)))).toBe(true);
});
