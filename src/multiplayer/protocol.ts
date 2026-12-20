import { court, type Vector } from "../game/arena";
import type { MatchView } from "../game/match-view";
import { maxNameLength, maxPlayers, playerName } from "../game/players";
import { maxSpectators, type Member, type RoomMode } from "./lobby";

export const protocolVersion = 1;
export const roomChannel = "unalive-room-v1";
export const maxPacketLength = 12_000;

export type ClientMessage =
  | { type: "hello"; version: number; name: string; supportsHiddenPositions?: true }
  | { type: "ready"; ready: boolean }
  | { type: "move"; matchId: number; round: number; sequence: number; direction: Vector }
  | { type: "aim"; matchId: number; round: number; angle: number | null }
  | { type: "ping"; id: number }
  | { type: "leave" };

export type Rejection = "full" | "playing" | "version" | "removed";
export type HostMessage =
  | { type: "welcome"; playerId: number | null; mode: RoomMode; hidePositions?: true }
  | { type: "roster"; members: Member[]; spectators: number }
  | { type: "lobby"; afterMatch: number }
  | { type: "frame"; matchId: number; sequence: number; sentAt: number; view: MatchView }
  | { type: "pong"; id: number; hostTime: number }
  | { type: "rejected"; reason: Rejection }
  | { type: "closed" };

type Dictionary = Record<string, unknown>;

function record(value: unknown): value is Dictionary {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function packet(value: unknown): Dictionary | null {
  if (typeof value !== "string" || value.length > maxPacketLength) return null;
  try {
    const message: unknown = JSON.parse(value);
    return record(message) ? message : null;
  } catch {
    return null;
  }
}

function number(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

function integer(value: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): value is number {
  return number(value, min, max) && Number.isSafeInteger(value);
}

function playerId(value: unknown): value is number {
  return integer(value, 0, maxPlayers - 1);
}

function angle(value: unknown): value is number | null {
  return value === null || number(value, -Math.PI, Math.PI);
}

function vector(value: unknown, min: number, width: number, height = width): value is Vector {
  return record(value) && number(value.x, min, width) && number(value.y, min, height);
}

export function decodeClientMessage(raw: unknown): ClientMessage | null {
  const message = packet(raw);
  if (!message) return null;
  const { type, version, name, ready, matchId, round, sequence, direction, angle: aim, id, supportsHiddenPositions } = message;

  switch (type) {
    case "hello":
      return integer(version, 1) && typeof name === "string" && name.length <= maxNameLength * 4 &&
        (supportsHiddenPositions === undefined || supportsHiddenPositions === true)
        ? { type, version, name: playerName(name), ...(supportsHiddenPositions && { supportsHiddenPositions }) } : null;
    case "ready":
      return typeof ready === "boolean" ? { type, ready } : null;
    case "move":
      return integer(matchId, 1) && integer(round, 1) && integer(sequence, 1) && vector(direction, -1, 1)
        ? { type, matchId, round, sequence, direction: { x: direction.x, y: direction.y } } : null;
    case "aim":
      return integer(matchId, 1) && integer(round, 1) && angle(aim) ? { type, matchId, round, angle: aim } : null;
    case "ping":
      return integer(id) ? { type, id } : null;
    case "leave":
      return { type };
    default:
      return null;
  }
}

function roster(value: unknown): value is Member[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > maxPlayers) return false;
  const ids = new Set<number>();
  return value.every(member => {
    if (!record(member) || !playerId(member.id) || ids.has(member.id) || typeof member.name !== "string" ||
      member.name !== playerName(member.name) || typeof member.ready !== "boolean" || typeof member.bot !== "boolean") return false;
    ids.add(member.id);
    return true;
  });
}

function matchView(value: unknown): value is MatchView {
  if (!record(value)) return false;
  const { phase, round, fighters, remaining, volley, positionsHidden } = value;
  if (phase !== "aiming" && phase !== "locked" && phase !== "reveal" && phase !== "aftermath" && phase !== "finished") return false;
  if (!integer(round, 1) || !number(remaining, 0, 10) || !Array.isArray(fighters) || fighters.length < 2 || fighters.length > maxPlayers) return false;
  if (positionsHidden !== undefined && positionsHidden !== true) return false;
  if (positionsHidden && (phase === "reveal" || phase === "aftermath")) return false;

  const ids = new Set<number>();
  let positionedFighters = 0;
  for (const fighter of fighters) {
    if (!record(fighter) || !playerId(fighter.id) || ids.has(fighter.id) || typeof fighter.name !== "string" ||
      fighter.name !== playerName(fighter.name) || typeof fighter.alive !== "boolean" || "aim" in fighter) return false;
    if (vector(fighter.position, 0, court.width, court.height)) positionedFighters++;
    else if (!positionsHidden || fighter.position !== null) return false;
    ids.add(fighter.id);
  }
  if (positionsHidden && positionedFighters > 1) return false;

  if (phase === "aiming" || phase === "locked") return volley === null;
  if (!record(volley)) return false;
  const { shots, eliminated, outcome } = volley;
  return Array.isArray(shots) && shots.length <= (positionsHidden ? 0 : fighters.length) && shots.every(shot => record(shot) && playerId(shot.shooterId) && ids.has(shot.shooterId) &&
    vector(shot.from, 0, court.width, court.height) && vector(shot.to, 0, court.width, court.height)) &&
    Array.isArray(eliminated) && eliminated.length <= fighters.length && eliminated.every(id => playerId(id) && ids.has(id)) &&
    record(outcome) && (outcome.kind === "draw" || (outcome.kind === "continue" && phase !== "finished") ||
      (outcome.kind === "win" && playerId(outcome.winnerId) && ids.has(outcome.winnerId) &&
        (outcome.reason === undefined || outcome.reason === "forfeit")));
}

export function decodeHostMessage(raw: unknown): HostMessage | null {
  const message = packet(raw);
  if (!message) return null;
  const { type, playerId: id, mode, members, afterMatch, matchId, sequence, sentAt, view, hostTime, reason, spectators = 0, hidePositions } = message;

  switch (type) {
    case "welcome":
      return ((playerId(id) && id > 0) || (id === null && mode === "group")) && (mode === "duel" || mode === "group") &&
        (hidePositions === undefined || hidePositions === true)
        ? { type, playerId: id, mode, ...(hidePositions && { hidePositions }) } : null;
    case "roster":
      return roster(members) && integer(spectators, 0, maxSpectators) ? { type, members, spectators } : null;
    case "lobby":
      return integer(afterMatch, 1) ? { type, afterMatch } : null;
    case "frame":
      return integer(matchId, 1) && integer(sequence, 1) && number(sentAt, 0, Number.MAX_SAFE_INTEGER) && matchView(view)
        ? { type, matchId, sequence, sentAt, view } : null;
    case "pong":
      return integer(message.id) && number(hostTime, 0, Number.MAX_SAFE_INTEGER) ? { type, id: message.id, hostTime } : null;
    case "rejected":
      return reason === "full" || reason === "playing" || reason === "version" || reason === "removed" ? { type, reason } : null;
    case "closed":
      return { type };
    default:
      return null;
  }
}
