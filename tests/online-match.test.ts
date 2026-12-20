import assert from "node:assert/strict";
import { test } from "node:test";
import { zero } from "../src/game/arena";
import { RoomClock } from "../src/multiplayer/clock";
import { GuestMatch } from "../src/multiplayer/guest-match";
import { HostMatch } from "../src/multiplayer/host-match";
import type { ClientMessage, HostMessage } from "../src/multiplayer/protocol";

function duel() {
  return new HostMatch(1, [{ id: 0, name: "Host", bot: false }, { id: 1, name: "Guest", bot: false }], 0);
}

test("host uses fresh sequenced guest intent and stops applying it when it expires", () => {
  const host = duel();
  const start = host.session.view().fighters[1].position;
  const right = { type: "move", matchId: 1, round: 1, sequence: 2, direction: { x: 1, y: 0 } } as const;
  assert.equal(host.takeMovement(1, right, 0), true);
  assert.equal(host.takeMovement(1, { ...right, sequence: 1 }, 1), false);
  assert.equal(host.takeMovement(1, { ...right, round: 2 }, 1), false);
  host.advance(90);
  const moved = host.session.view().fighters[1].position;
  assert.ok(moved && start && moved.x > start.x);
  host.advance(350);
  assert.deepEqual(host.session.view().fighters[1].position, moved);
});

test("host accepts one final aim per guest after lock and publishes a simultaneous draw", () => {
  const host = duel();
  const aim = { type: "aim", matchId: 1, round: 1, angle: Math.PI / 2 } as const;
  assert.equal(host.takeAim(1, aim), false);
  for (let now = 100; now <= 6000; now += 100) {
    host.session.step({ move: zero, aim: -Math.PI / 2 }, 0.1, now);
    host.advance(now);
  }
  assert.equal(host.session.view().phase, "locked");
  assert.equal(host.takeAim(1, { ...aim, matchId: 9 }), false);
  assert.equal(host.takeAim(1, aim), true);
  assert.equal(host.takeAim(1, { ...aim, angle: 0 }), false);
  assert.equal(host.session.view().volley, null);
  for (let now = 6100; now <= 6900; now += 100) host.advance(now);
  assert.equal(host.session.view().phase, "reveal");
  assert.deepEqual(host.session.view().volley?.outcome, { kind: "draw" });
});

test("guest sends movement without aim and reveals exactly once on the host's lock", () => {
  const host = duel();
  const view = host.session.view();
  const first: Extract<HostMessage, { type: "frame" }> = { type: "frame", matchId: 1, sequence: 1, sentAt: 0, view };
  const messages: ClientMessage[] = [];
  const guest = new GuestMatch(1, first, 0, new RoomClock(), message => { messages.push(message); return true; });
  guest.session.step({ move: { x: 1, y: 0 }, aim: 0.25 }, 0.02, 20);
  assert.deepEqual(messages, [{ type: "move", matchId: 1, round: 1, sequence: 1, direction: { x: 1, y: 0 } }]);
  guest.session.step({ move: zero, aim: 2 }, 0.02, 6050);
  assert.equal(guest.session.view().phase, "locked");
  assert.equal(guest.session.aim(), 0.25);
  const lock = { ...first, sequence: 2, view: { ...view, phase: "locked" as const } };
  guest.receive(lock, 6055);
  guest.receive({ ...lock, sequence: 3 }, 6060);
  guest.receive(first, 6065);
  assert.deepEqual(messages.at(-1), { type: "aim", matchId: 1, round: 1, angle: 0.25 });
  assert.equal(messages.length, 2);
});

test("a departing player forfeits a duel and a later departure leaves the result intact", () => {
  const host = duel();
  host.forfeit(1);
  assert.equal(host.session.view().phase, "finished");
  assert.deepEqual(host.session.view().volley?.outcome, { kind: "win", winnerId: 0, reason: "forfeit" });
  host.forfeit(0);
  assert.deepEqual(host.session.view().volley?.outcome, { kind: "win", winnerId: 0, reason: "forfeit" });
});

test("a stalled host honors the countdown deadline without warping positions or skipping the reveal window", () => {
  const host = duel();
  const start = host.session.view().fighters[0].position;
  host.session.step({ move: { x: 1, y: 0 }, aim: null }, 0, 0);
  host.advance(5500);
  const aiming = host.session.view();
  assert.ok(aiming.remaining <= 0.51 && aiming.remaining >= 0.49);
  assert.deepEqual(aiming.fighters[0].position, start);
  host.advance(6000);
  assert.equal(host.session.view().phase, "locked");
  host.advance(8000);
  assert.equal(host.session.view().phase, "locked");
});

test("a guest sends no idle movement and publishes one stop after releasing the stick", () => {
  const host = duel();
  const first: Extract<HostMessage, { type: "frame" }> = { type: "frame", matchId: 1, sequence: 1, sentAt: 0, view: host.session.view() };
  const messages: ClientMessage[] = [];
  const guest = new GuestMatch(1, first, 0, new RoomClock(), message => { messages.push(message); return true; });
  guest.session.step({ move: zero, aim: null }, 0.02, 20);
  guest.session.step({ move: { x: 1, y: 0 }, aim: null }, 0.02, 60);
  guest.session.step({ move: zero, aim: null }, 0.02, 80);
  guest.session.step({ move: zero, aim: null }, 0.02, 200);
  assert.deepEqual(messages.map(message => message.type === "move" && message.direction), [{ x: 1, y: 0 }, zero]);
});
