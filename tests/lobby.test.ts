import assert from "node:assert/strict";
import { test } from "node:test";
import { LobbyRoster } from "../src/multiplayer/lobby";

test("a duel reserves exactly one guest seat and waits for readiness", () => {
  const lobby = new LobbyRoster("duel", "Rook");
  assert.equal(lobby.canStart(), false);
  assert.equal(lobby.addGuest("Mica"), 1);
  assert.equal(lobby.addGuest("Too late"), null);
  assert.equal(lobby.addBot(), null);
  assert.equal(lobby.canStart(), false);
  lobby.setReady(1, true);
  assert.equal(lobby.canStart(), true);
  lobby.resetReadiness();
  assert.equal(lobby.canStart(), false);
  assert.equal(lobby.members()[0].ready, true);
});

test("group seats stay stable across joins, bots, and departures", () => {
  const lobby = new LobbyRoster("group", "Rook");
  assert.equal(lobby.addGuest("Ash"), 1);
  for (let id = 2; id < 8; id++) assert.equal(lobby.addBot(), id);
  assert.equal(lobby.addGuest("Crow"), null);
  assert.equal(lobby.remove(0), false);
  assert.equal(lobby.remove(1), true);
  assert.equal(lobby.canStart(), true);
  assert.equal(lobby.addGuest("Crow"), 1);
  assert.equal(lobby.canStart(), false);
  assert.equal(lobby.members()[2].id, 2);
});
