import assert from "node:assert/strict";
import { test } from "node:test";
import { issueIceConfig } from "../src/server/turn-credentials";

const env = { CLOUDFLARE_TURN_KEY_ID: "test-key", CLOUDFLARE_TURN_KEY_SECRET: "unit-test-provider-key" };
const iceServers = [
  { urls: "stun:stun.example.test:3478" },
  { urls: ["turn:turn.example.test:3478?transport=udp", "turns:turn.example.test:443?transport=tcp"], username: "temporary-user", credential: "temporary-password" },
];

function iceRequest(headers: HeadersInit = { "X-Unalive-ICE": "1", "Sec-Fetch-Site": "same-origin" }) {
  return new Request("https://game.example.test/api/ice-config", { method: "POST", headers });
}

test("only temporary credentials reach the game and the response cannot be cached", async () => {
  let providerCalls = 0;
  const response = await issueIceConfig(iceRequest(), env, async (address, options) => {
    providerCalls++;
    assert.equal(address, "https://rtc.live.cloudflare.com/v1/turn/keys/test-key/credentials/generate-ice-servers");
    assert.equal(options?.method, "POST");
    assert.equal(new Headers(options?.headers).get("Authorization"), `Bearer ${env.CLOUDFLARE_TURN_KEY_SECRET}`);
    assert.equal(options?.body, JSON.stringify({ ttl: 7200 }));
    assert.equal(options?.redirect, "error");
    assert.ok(options?.signal);
    return Response.json({
      iceServers: [{ ...iceServers[0], unexpected: env.CLOUDFLARE_TURN_KEY_SECRET }, iceServers[1]],
      unexpected: env.CLOUDFLARE_TURN_KEY_SECRET,
    }, { status: 201, headers: { "Set-Cookie": "provider=private" } });
  });
  assert.equal(providerCalls, 1);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("Cache-Control") ?? "", /\bno-store\b/);
  assert.equal(response.headers.get("CDN-Cache-Control"), "no-store");
  assert.equal(response.headers.get("Set-Cookie"), null);
  assert.deepEqual(await response.json(), { iceServers });
});

test("cross-site, same-site subdomains, and requests without the game header cannot mint credentials", async () => {
  const unexpectedProvider = async () => assert.fail("this request must never reach Cloudflare");
  const rejectedRequests: HeadersInit[] = [
    {},
    { "Sec-Fetch-Site": "cross-site", "X-Unalive-ICE": "1" },
    { "Sec-Fetch-Site": "same-site", "X-Unalive-ICE": "1" },
  ];
  for (const headers of rejectedRequests) {
    const response = await issueIceConfig(iceRequest(headers), env, unexpectedProvider);
    assert.equal(response.status, 403);
  }
});

test("missing deployment configuration does not call Cloudflare", async () => {
  const response = await issueIceConfig(iceRequest(), { CLOUDFLARE_TURN_KEY_ID: "test-key" }, async () => assert.fail("missing secret"));
  assert.equal(response.status, 503);
  assert.match(response.headers.get("Cache-Control") ?? "", /\bno-store\b/);
});

test("upstream failures, invalid JSON, and STUN-only responses fail without exposing provider details", async () => {
  for (const upstream of [
    new Response("upstream details", { status: 429 }),
    new Response("upstream details"),
    Response.json({ iceServers: [iceServers[0]] }),
  ]) {
    const response = await issueIceConfig(iceRequest(), env, async () => upstream);
    assert.equal(response.status, 502);
    assert.deepEqual(await response.json(), { error: "Managed relay is temporarily unavailable." });
  }
});

test("canceling the browser request also cancels the pending provider request", async () => {
  const controller = new AbortController();
  const request = new Request(iceRequest(), { signal: controller.signal });
  const pending = issueIceConfig(request, env, async (_address, options) => {
    assert.ok(options?.signal);
    return new Promise((_resolve, reject) => {
      options.signal?.addEventListener("abort", () => reject(options.signal?.reason), { once: true });
    });
  });
  controller.abort();
  assert.equal((await pending).status, 502);
});
