import assert from "node:assert/strict";
import { test } from "node:test";
import { createMatch } from "../src/game/match";
import { publicMatchView } from "../src/game/match-view";
import { decodeClientMessage, decodeHostMessage, maxPacketLength } from "../src/multiplayer/protocol";

test("movement packets drop unrecognized fields and reject malformed vectors", () => {
  const move = { type: "move", matchId: 1, round: 2, sequence: 10, direction: { x: 1, y: 0 } };
  assert.deepEqual(decodeClientMessage(JSON.stringify({ ...move, angle: 1, position: { x: 0, y: 0 }, playerId: 0 })), move);
  assert.equal(decodeClientMessage(JSON.stringify({ ...move, direction: { x: 2, y: 0 } })), null);
  assert.equal(decodeClientMessage(JSON.stringify({ ...move, sequence: 0 })), null);
  assert.equal(decodeClientMessage(JSON.stringify({ ...move, round: "2" })), null);
});

test("packet parsing rejects oversized payloads and malformed JSON", () => {
  assert.equal(decodeClientMessage("x".repeat(maxPacketLength + 1)), null);
  assert.equal(decodeClientMessage("{"), null);
  assert.equal(decodeClientMessage({ type: "leave" }), null);
  assert.equal(decodeClientMessage('["leave"]'), null);
  assert.equal(decodeClientMessage('{"type":"aim","matchId":1,"round":1,"angle":3.2}'), null);
});

test("public frames never contain aim or shots during countdown and lock", () => {
  const match = createMatch("Rook", 1);
  match.fighters[0].aim = 0.25;
  match.fighters[1].aim = -0.5;
  const view = publicMatchView(match);
  const envelope = { type: "frame", matchId: 1, sequence: 1, sentAt: 0, view };
  assert.deepEqual(decodeHostMessage(JSON.stringify(envelope)), envelope);
  assert.equal(view.volley, null);
  assert.ok(view.fighters.every(fighter => !("aim" in fighter)));
  for (const phase of ["aiming", "locked"]) {
    const leak = { ...view, phase, fighters: [{ ...view.fighters[0], aim: 1 }, view.fighters[1]] };
    assert.equal(decodeHostMessage(JSON.stringify({ ...envelope, view: leak })), null);
    assert.equal(decodeHostMessage(JSON.stringify({ ...envelope, view: { ...view, phase, volley: { shots: [], eliminated: [] } } })), null);
  }
});
