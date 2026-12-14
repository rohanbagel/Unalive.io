import assert from "node:assert/strict";
import { test } from "node:test";
import { HostMatch } from "../src/multiplayer/host-match";

test("a guest who misses the lock window contributes no shot, even when their aim arrives during reveal", () => {
  const host = new HostMatch(7, [{ id: 0, name: "Rook", bot: false }, { id: 4, name: "Mica", bot: false }], 0);
  for (let time = 100; time <= 6900; time += 100) host.advance(time);
  const view = host.session.view();
  assert.equal(view.phase, "reveal");
  assert.equal(host.takeAim(4, { type: "aim", matchId: 7, round: 1, angle: 1 }), false);
  assert.deepEqual(view.volley?.shots, []);
  assert.deepEqual(view.volley?.outcome, { kind: "continue" });
});
