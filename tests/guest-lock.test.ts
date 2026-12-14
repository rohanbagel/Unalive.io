import assert from "node:assert/strict";
import { test } from "node:test";
import { zero } from "../src/game/arena";
import { RoomClock } from "../src/multiplayer/clock";
import { GuestMatch } from "../src/multiplayer/guest-match";
import { HostMatch } from "../src/multiplayer/host-match";
import type { ClientMessage, HostMessage } from "../src/multiplayer/protocol";

function opening(): Extract<HostMessage, { type: "frame" }> {
  const host = new HostMatch(1, [{ id: 0, name: "Rook", bot: false }, { id: 1, name: "Mica", bot: false }], 0);
  return { type: "frame", sentAt: 0, sequence: 1, matchId: 1, view: host.session.view() };
}

test("late aiming snapshots cannot reopen a guest's clock after its local lock", () => {
  const first = opening();
  const guest = new GuestMatch(1, first, 0, new RoomClock(), () => true);
  guest.session.step({ move: zero, aim: 0.25 }, 0.01, 5990);
  guest.session.step({ move: zero, aim: -1 }, 0.01, 6000);
  guest.receive({ ...first, sequence: 2, view: { ...first.view, remaining: 0.3 } }, 6010);
  guest.session.step({ move: zero, aim: 0.9 }, 0.01, 6020);
  assert.equal(guest.session.view().phase, "locked");
  assert.equal(guest.session.aim(), 0.25);
});

test("a spectator receives each phase without emitting movement or final aim", () => {
  const first = opening();
  const messages: ClientMessage[] = [];
  const watcher = new GuestMatch(null, first, 0, new RoomClock(), message => { messages.push(message); return true; });
  watcher.session.step({ move: { x: 1, y: 0 }, aim: 0.5 }, 0.02, 20);
  watcher.receive({ ...first, sequence: 2, view: { ...first.view, phase: "locked" } }, 6000);
  assert.deepEqual(messages, []);
  assert.equal(watcher.session.aim(), null);
});
