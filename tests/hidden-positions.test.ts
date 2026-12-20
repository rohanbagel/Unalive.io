import assert from "node:assert/strict";
import { test } from "node:test";
import { court, zero } from "../src/game/arena";
import { advanceMatch, advanceRosterMatch, createMatch, createRosterMatch, roundDuration } from "../src/game/match";
import { publicMatchView } from "../src/game/match-view";
import { HostMatch } from "../src/multiplayer/host-match";
import { decodeClientMessage, decodeHostMessage, protocolVersion } from "../src/multiplayer/protocol";

const players = [
  { id: 0, name: "Rook", bot: false },
  { id: 1, name: "Mica", bot: false },
  { id: 3, name: "Ash", bot: false },
];

function advanceHost(host: HostMatch, until: number, from = 0) {
  for (let now = from + 100; now <= until; now += 100) host.advance(now);
}

test("hidden snapshots reveal only the receiver's position until the volley", () => {
  const host = new HostMatch(1, players, 0, true);
  for (const until of [0, 6000]) {
    advanceHost(host, until);
    for (const viewer of [0, 1, 3, null]) {
      const view = host.viewFor(viewer);
      assert.equal(view.positionsHidden, true);
      assert.deepEqual(view.fighters.filter(fighter => fighter.position).map(fighter => fighter.id), viewer === null ? [] : [viewer]);
      assert.equal(view.volley, null);
    }
  }

  advanceHost(host, 6900, 6000);
  assert.equal(host.viewFor(1).phase, "reveal");
  assert.ok(host.viewFor(null).fighters.every(fighter => fighter.position));
  assert.deepEqual(host.viewFor(1), host.viewFor(3));
  assert.deepEqual(host.viewFor(null), host.session.view());
});

test("a forfeit before the volley ends the round without disclosing concealed positions", () => {
  const host = new HostMatch(1, players.slice(0, 2), 0, true);
  host.forfeit(1);
  const view = host.viewFor(null);
  assert.equal(view.phase, "finished");
  assert.equal(view.positionsHidden, true);
  assert.deepEqual(view.volley?.outcome, { kind: "win", winnerId: 0, reason: "forfeit" });
  assert.deepEqual(view.volley?.shots, []);
  assert.ok(view.fighters.every(fighter => fighter.position === null));
});

test("hidden rounds put survivors in new, separated positions within the court", () => {
  const roster = Array.from({ length: 8 }, (_, id) => ({ id, name: `Player ${id}`, bot: false }));
  const match = createRosterMatch(roster, { hidePositions: true });
  for (const fighter of match.fighters) fighter.position = { x: 50, y: 50 };
  const seconds = roundDuration.aiming + roundDuration.locked + roundDuration.reveal + roundDuration.aftermath;
  advanceRosterMatch(match, new Map(), seconds, () => 0.5);
  assert.equal(match.round, 2);
  assert.equal(publicMatchView(match, 0).positionsHidden, true);
  for (const fighter of match.fighters) {
    const { x, y } = fighter.position;
    assert.ok(x >= court.radius && x <= court.width - court.radius);
    assert.ok(y >= court.radius && y <= court.height - court.radius);
    assert.notDeepEqual(fighter.position, { x: 50, y: 50 });
    assert.ok(match.fighters.every(other => other === fighter || Math.hypot(other.position.x - x, other.position.y - y) > court.radius * 2));
  }
});

test("bot movement and aim are independent of concealed opponents", () => {
  function botAgainst(opponentX: number) {
    const match = createMatch("Rook", 1, true);
    match.fighters[0].position = { x: opponentX, y: 550 };
    match.fighters[1].position = { x: 300, y: 150 };
    advanceMatch(match, { move: zero, aim: null }, 0.1, () => 0.5);
    return match.fighters[1];
  }
  assert.deepEqual(botAgainst(150), botAgainst(550));
});

test("the wire accepts private projections and existing visible clients", () => {
  const host = new HostMatch(1, players, 0, true);
  const view = host.viewFor(1);
  const frame = { type: "frame", matchId: 1, sequence: 1, sentAt: 0, view };
  assert.deepEqual(decodeHostMessage(JSON.stringify(frame)), frame);

  const extraPosition = { ...view, fighters: view.fighters.map(fighter => ({ ...fighter, position: fighter.position ?? { x: 150, y: 200 } })) };
  assert.equal(decodeHostMessage(JSON.stringify({ ...frame, view: extraPosition })), null);
  const hello = { type: "hello", version: protocolVersion, name: "Mica" };
  assert.deepEqual(decodeClientMessage(JSON.stringify(hello)), hello);
  assert.deepEqual(decodeHostMessage(JSON.stringify({ type: "welcome", mode: "duel", playerId: 1 })), { type: "welcome", mode: "duel", playerId: 1 });
});
