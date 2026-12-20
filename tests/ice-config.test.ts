import assert from "node:assert/strict";
import { test } from "node:test";
import { readIceServers } from "../src/multiplayer/ice-servers";

test("a credential endpoint can supply STUN and short-lived TURN credentials", () => {
  const iceServers = [
    { urls: "stun:relay.example.test:3478" },
    { urls: ["turn:relay.example.test:3478?transport=udp", "turns:relay.example.test:5349?transport=tcp"], username: "test-user", credential: "test-credential" },
  ];
  assert.deepEqual(readIceServers({ iceServers }), iceServers);
});

test("an empty, invalid, or unauthenticated ICE response can fall back to the built-in configuration", () => {
  for (const value of [null, [], { iceServers: [] }, { iceServers: [{ urls: "https://example.test" }] },
    { iceServers: [{ urls: "turn:relay.example.test:3478", username: "test-user" }] }]) {
    assert.equal(readIceServers(value), undefined);
  }
});
