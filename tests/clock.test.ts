import assert from "node:assert/strict";
import { test } from "node:test";
import { RoomClock } from "../src/multiplayer/clock";

test("clock sync discounts an outlier RTT and estimates one-way snapshot transit", () => {
  const clock = new RoomClock();
  assert.equal(clock.transit(600, 1120), 0);
  clock.sample(1000, 1040, 520);
  clock.sample(1040, 1640, 1250);
  clock.sample(1600, 3800, 0);
  assert.equal(clock.transit(600, 1120), 20);
  assert.equal(clock.transit(600, 1090), 0);
  assert.equal(clock.transit(600, 4250), 1000);
});
