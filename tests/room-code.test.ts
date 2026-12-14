import assert from "node:assert/strict";
import { test } from "node:test";
import { playerName } from "../src/game/players";
import { createRoomCode, inviteUrl, readRoomCode, roomPeerId } from "../src/multiplayer/room-code";

test("room codes use eight readable symbols and a versioned signaling name", () => {
  const code = createRoomCode(new Uint8Array([0, 255, 31, 32, 128, 19, 77, 10]));
  assert.equal(code.length, 8);
  assert.equal(readRoomCode(code), code);
  assert.equal(roomPeerId(code), `unalive-room-v1-${code}`);
  assert.ok(!/[01IO]/.test(code));
});

test("a copied invite and a grouped manual code locate the same room", () => {
  assert.equal(readRoomCode(inviteUrl("https://example.test", "ABCDEF23")), "ABCDEF23");
  assert.equal(readRoomCode(" abcd-ef23 "), "ABCDEF23");
  for (const input of ["", "ABCDE0I1", "ABCDEF233", "https://example.test/?code=ABCDEF23", "https://"]) {
    assert.equal(readRoomCode(input), null);
  }
});

test("display names trim control characters and preserve Unicode characters", () => {
  assert.equal(playerName("  Róok 🦉\u202e "), "Róok 🦉");
  assert.equal(playerName("\u0001  "), "Player");
  assert.equal(Array.from(playerName("🐱".repeat(21))).length, 20);
});
