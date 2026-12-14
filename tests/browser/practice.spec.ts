import { expect } from "@playwright/test";
import { test } from "./room-fixture";

test("local practice still starts without opening a signaling socket", async ({ roomPage }) => {
  const page = await roomPage(true);
  const sockets: string[] = [];
  page.on("websocket", socket => sockets.push(socket.url()));
  await page.goto("/");
  await page.getByRole("button", { name: "Play bots" }).click();
  await page.getByRole("radio", { name: "7 bots" }).check();
  await page.getByRole("button", { name: "Start match" }).click();
  await expect(page.getByText("8 left", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Touch controls")).toBeVisible();
  expect(sockets.filter(url => url.includes("/peerjs"))).toHaveLength(0);
});
