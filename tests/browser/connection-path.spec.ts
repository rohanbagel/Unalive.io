import { expect, type Page } from "@playwright/test";
import { observeConnections, selectedPaths } from "./connection-fixture";
import { startDuel, test } from "./room-fixture";

const directPair = {
  local: expect.stringMatching(/^(host|srflx|prflx)$/),
  remote: expect.stringMatching(/^(host|srflx|prflx)$/),
  relayProtocol: null,
};

async function requireWebRtc(page: Page) {
  await page.goto("/");
  const available = await page.evaluate(() => typeof window.RTCPeerConnection?.prototype.createDataChannel === "function");
  test.skip(!available, "This browser build does not expose WebRTC data channels.");
}

async function finishDuel(host: Page, guest: Page) {
  await host.keyboard.down("ArrowUp");
  await guest.keyboard.down("ArrowDown");
  await Promise.all([host, guest].map(page => expect(page.getByRole("heading", { name: "Draw" })).toBeVisible()));
  await host.keyboard.up("ArrowUp");
  await guest.keyboard.up("ArrowDown");
}

test("a duel completes with a direct ICE pair on both browsers", async ({ roomPage }) => {
  const host = await roomPage();
  const guest = await roomPage(true);
  await requireWebRtc(host);
  await Promise.all([observeConnections(host), observeConnections(guest)]);
  await startDuel(host, guest);
  await expect.poll(() => selectedPaths(host)).toEqual([directPair]);
  await expect.poll(() => selectedPaths(guest)).toEqual([directPair]);
  await finishDuel(host, guest);
});

const turnUrl = process.env.UNALIVE_TEST_TURN_URL;
const forceRelay = process.env.UNALIVE_TEST_FORCE_RELAY === "1";
const useCredentialFixture = Boolean(turnUrl && !process.env.UNALIVE_TEST_URL);
const credentialFixture = "**/__fixtures/ice-config";

if (turnUrl || forceRelay) {
  test("a relay-only duel completes with a selected TURN pair on both browsers", async ({ roomPage }) => {
    const host = await roomPage();
    const guest = await roomPage(true);
    await requireWebRtc(host);
    const servers = turnUrl ? [{ urls: turnUrl, username: process.env.UNALIVE_TEST_TURN_USERNAME, credential: process.env.UNALIVE_TEST_TURN_CREDENTIAL }] : undefined;
    const fetched = new Set<Page>();
    if (useCredentialFixture) {
      await Promise.all([host, guest].map(page => page.route(credentialFixture, async route => {
        fetched.add(page);
        await route.fulfill({ json: { iceServers: servers } });
      })));
    }
    const relay = useCredentialFixture ? {} : { servers };
    await Promise.all([observeConnections(host, relay), observeConnections(guest, relay)]);
    await startDuel(host, guest);
    if (useCredentialFixture) expect(fetched.size).toBe(2);

    const protocol = process.env.UNALIVE_TEST_EXPECT_RELAY_PROTOCOL;
    const pair = expect.objectContaining({ local: "relay", remote: "relay", ...(protocol && { relayProtocol: protocol }) });
    await expect.poll(() => selectedPaths(host)).toEqual([pair]);
    await expect.poll(() => selectedPaths(guest)).toEqual([pair]);
    await finishDuel(host, guest);
  });
}

if (useCredentialFixture) {
  test("an unavailable credential endpoint falls back to a working direct connection", async ({ roomPage }) => {
    const host = await roomPage();
    const guest = await roomPage(true);
    await requireWebRtc(host);
    const fetched = new Set<Page>();
    await Promise.all([host, guest].map(page => page.route(credentialFixture, async route => {
      fetched.add(page);
      await route.fulfill({ status: 503, body: "Temporarily unavailable" });
    })));
    await Promise.all([observeConnections(host), observeConnections(guest)]);
    await startDuel(host, guest);
    expect(fetched.size).toBe(2);
    await expect.poll(() => selectedPaths(host)).toEqual([directPair]);
  });
}
