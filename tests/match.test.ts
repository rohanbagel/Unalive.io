import assert from "node:assert/strict";
import { test } from "node:test";
import { court, hitsDot, shotEndpoint, zero } from "../src/game/arena";
import { advanceMatch, createMatch, roundDuration } from "../src/game/match";
import { resolveVolley, type Fighter } from "../src/game/volley";

function fighter(id: number, x: number, y: number, aim: number | null, alive = true): Fighter {
  return { id, name: String(id), position: { x, y }, aim, alive };
}

const idle = { move: zero, aim: null };

test("two players who hit each other both fire and draw", () => {
  const volley = resolveVolley([fighter(0, 100, 200, 0), fighter(1, 500, 200, Math.PI)]);
  assert.deepEqual(volley.shots.map(shot => shot.shooterId), [0, 1]);
  assert.deepEqual([...volley.eliminated].sort(), [0, 1]);
  assert.deepEqual(volley.outcome, { kind: "draw" });
});

test("a shot can hit several dots without hitting anyone behind the shooter", () => {
  const volley = resolveVolley([
    fighter(0, 150, 400, 0), fighter(1, 300, 400, null), fighter(2, 500, 400, null), fighter(3, 100, 400, null),
  ]);
  assert.deepEqual([...volley.eliminated], [1, 2]);
  assert.deepEqual(volley.outcome, { kind: "continue" });
});

test("missing aim fires no shot and previously eliminated players cannot affect the volley", () => {
  const volley = resolveVolley([fighter(0, 100, 200, 0), fighter(1, 400, 200, null), fighter(2, 500, 200, Math.PI, false)]);
  assert.deepEqual(volley.shots.map(shot => shot.shooterId), [0]);
  assert.deepEqual([...volley.eliminated], [1]);
  assert.deepEqual(volley.outcome, { kind: "win", winnerId: 0 });
});

test("rays stop at the court edge and count a tangent to a dot", () => {
  const position = { x: 100, y: 100 };
  const endpoint = shotEndpoint(position, 0);
  assert.deepEqual(endpoint, { x: court.width, y: 100 });
  assert.equal(hitsDot(position, endpoint, { x: 300, y: 100 + court.radius }), true);
  assert.equal(hitsDot(position, endpoint, { x: 300, y: 101 + court.radius }), false);
});

test("eight-player practice starts inside the court and keeps movement independent of aiming", () => {
  const match = createMatch("Player", 7);
  const player = match.fighters[0];
  const start = { ...player.position };
  advanceMatch(match, { move: { x: 1, y: 0 }, aim: -Math.PI / 2 }, 0.2, () => 0.5);
  assert.equal(match.fighters.length, 8);
  assert.ok(player.position.x > start.x);
  assert.equal(player.position.y, start.y);
  assert.equal(player.aim, -Math.PI / 2);
  for (const { position } of match.fighters) {
    assert.ok(position.x >= court.radius && position.x <= court.width - court.radius);
    assert.ok(position.y >= court.radius && position.y <= court.height - court.radius);
  }
});

test("positions and aim freeze at lock and the volley is published at reveal", () => {
  const match = createMatch("Player", 1);
  const player = match.fighters[0];
  advanceMatch(match, { move: { x: 1, y: 1 }, aim: -1 }, roundDuration.aiming, () => 0.5);
  const locked = { ...player.position };
  assert.equal(locked.x, court.width - court.radius);
  assert.equal(locked.y, court.height - court.radius);
  assert.equal(match.phase, "locked");
  assert.equal(match.volley, null);
  advanceMatch(match, { move: { x: -1, y: -1 }, aim: 2 }, roundDuration.locked, () => 0.5);
  assert.equal(match.phase, "reveal");
  assert.deepEqual(player.position, locked);
  assert.equal(player.aim, -1);
  assert.ok(match.volley);
});

test("survivors proceed together and the next round clears previous aims", () => {
  const match = createMatch("Player", 3);
  match.bots = [];
  match.fighters = [fighter(0, 100, 100, 0), fighter(1, 500, 100, null), fighter(2, 400, 400, null), fighter(3, 400, 500, null)];
  advanceMatch(match, idle, roundDuration.aiming + roundDuration.locked + roundDuration.reveal + roundDuration.aftermath);
  assert.equal(match.phase, "aiming");
  assert.equal(match.round, 2);
  assert.deepEqual(match.fighters.filter(fighter => fighter.alive).map(fighter => fighter.id), [0, 2, 3]);
  assert.equal(match.fighters[0].aim, null);
});
