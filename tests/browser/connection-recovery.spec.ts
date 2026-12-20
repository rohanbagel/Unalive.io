import { expect, type WebSocketRoute } from "@playwright/test";
import { droppedGameMessages, isSignalingSocket, observeConnections, selectedPaths, silenceGameTraffic } from "./connection-fixture";
import { createRoom, joinRoom, startDuel, test } from "./room-fixture";
import { captureMessages, roomMessages } from "./wire";

test("an existing guest can still play when signaling drops, and the same invite works after recovery", async ({ roomPage }) => {
  const host = await roomPage();
  const guest = await roomPage(true);
  const later = await roomPage();
  let roomSocket: WebSocketRoute | undefined;
  let unavailable = false;
  let refused = 0;
  let accepted = 0;
  await host.routeWebSocket(isSignalingSocket, socket => {
    if (unavailable) {
      refused++;
      socket.close({ code: 1013, reason: "Temporary signaling interruption" });
    } else {
      const server = socket.connectToServer();
      server.onMessage(message => {
        if (typeof message === "string" && JSON.parse(message).type === "OPEN") {
          roomSocket = socket;
          accepted++;
        }
        socket.send(message);
      });
    }
  });
  const code = await createRoom(host, { group: true });
  await joinRoom(guest, code, "Mica");
  await expect(host.getByText("2 of 8 players")).toBeVisible();

  unavailable = true;
  if (!roomSocket) throw new Error("The room's signaling socket never registered.");
  roomSocket.close({ code: 1013, reason: "Temporary signaling interruption" });
  await guest.getByRole("button", { name: "Ready", exact: true }).click();
  await expect(host.getByRole("button", { name: "Start match" })).toBeEnabled();
  await expect.poll(() => refused).toBeGreaterThan(0);
  unavailable = false;
  await expect.poll(() => accepted).toBe(2);

  await joinRoom(later, code, "Nix");
  await expect(host.getByText("3 of 8 players")).toBeVisible();
  await later.getByRole("button", { name: "Ready", exact: true }).click();
  await host.getByRole("button", { name: "Start match" }).click();
  await expect(guest.getByText("3 left", { exact: true })).toBeVisible();
});

test("a room can be retried after signaling is unavailable at startup", async ({ roomPage }) => {
  const host = await roomPage();
  let unavailable = true;
  await host.routeWebSocket(isSignalingSocket, socket => {
    if (unavailable) socket.close({ code: 1013, reason: "Temporary signaling interruption" });
    else socket.connectToServer();
  });
  await host.goto("/");
  await host.getByRole("button", { name: "Create room", exact: true }).click();
  await host.getByRole("button", { name: "Create room", exact: true }).click();
  await expect(host.getByRole("alert").filter({ hasText: "Couldn’t create a room" })).toBeVisible();

  unavailable = false;
  await host.getByRole("button", { name: "Create new room" }).click();
  await expect(host.getByRole("heading", { name: "Private 1v1" })).toBeVisible();
});

test("a browser without data channels gets a clear error and can still play bots", async ({ roomPage }) => {
  const page = await roomPage();
  await page.addInitScript(() => {
    // PeerJS's WebRTC adapter can restore the constructor from a browser-prefixed alias.
    for (const name of ["RTCPeerConnection", "webkitRTCPeerConnection", "mozRTCPeerConnection"]) {
      Object.defineProperty(window, name, { value: undefined, configurable: true });
    }
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Create room", exact: true }).click();
  await page.getByRole("button", { name: "Create room", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "This browser can’t open WebRTC data channels" })).toBeVisible();
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByRole("button", { name: "Back" }).click();
  await page.getByRole("button", { name: "Play bots" }).click();
  await page.getByRole("button", { name: "Start match" }).click();
  await expect(page.getByRole("heading", { name: "Round 1" })).toBeVisible();
});

test("brief game-message silence keeps the seat and sustained silence causes a forfeit", async ({ roomPage }) => {
  const host = await roomPage();
  const guest = await roomPage(true);
  await observeConnections(guest);
  await captureMessages(host);
  await startDuel(host, guest);
  await silenceGameTraffic(guest, true);
  await guest.keyboard.down("KeyD");
  await expect.poll(() => droppedGameMessages(guest)).toBeGreaterThan(1);
  await expect.poll(() => selectedPaths(guest)).not.toHaveLength(0);
  await expect(host.getByText("2 left", { exact: true })).toBeVisible();
  await expect(guest.getByRole("img")).toBeVisible();
  const previousPongs = (await roomMessages(host)).filter(message => message.type === "pong").length;
  await silenceGameTraffic(guest, false);
  await guest.keyboard.up("KeyD");
  await expect.poll(async () => (await roomMessages(host)).filter(message => message.type === "pong").length).toBeGreaterThan(previousPongs);

  await silenceGameTraffic(guest, true);
  await expect(host.getByRole("heading", { name: "You won" })).toBeVisible({ timeout: 20_000 });
  await expect(host.getByText("The match ended when the last opponent left.")).toBeVisible();
  await expect(guest.getByRole("heading", { name: "Room closed" })).toBeVisible();
});
