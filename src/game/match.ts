import { clamp, court, limitVector, zero, type Vector } from "./arena";
import { decideBot, type Bot } from "./bots";
import { resolveVolley, type Fighter, type Volley } from "./volley";

export const localPlayerId = 0;
export const roundDuration = { aiming: 6, locked: 0.35, reveal: 0.24, aftermath: 1.25 };
export const botNames = ["Crumb", "Pickle", "Noodle", "Bean", "Moth", "Tater", "Pebble"] as const;
export const botCounts = [1, 3, 7] as const;
export type BotCount = (typeof botCounts)[number];
export type Phase = keyof typeof roundDuration | "finished";
export type MatchInput = { move: Vector; aim: number | null };
export type MatchPlayer = { id: number; name: string; bot: boolean };

export type Match = {
  phase: Phase;
  round: number;
  elapsed: number;
  fighters: Fighter[];
  bots: Bot[];
  volley: Volley | null;
  lockSeconds: number;
  hidePositions: boolean;
  roundRevealed: boolean;
};

export function createMatch(name: string, botCount: BotCount, hidePositions = false): Match {
  const players = [name, ...botNames.slice(0, botCount)].map((name, id) => ({ id, name, bot: id !== localPlayerId }));
  return createRosterMatch(players, { hidePositions });
}

export function createRosterMatch(players: readonly MatchPlayer[], { lockSeconds = roundDuration.locked, hidePositions = false } = {}): Match {
  const fighters = players.map(({ name, id }, slot) => {
    const angle = Math.PI / 2 + slot / players.length * 2 * Math.PI;
    return {
      id, name, aim: null, alive: true,
      position: { x: court.width / 2 + Math.cos(angle) * 192, y: court.height / 2 + Math.sin(angle) * 255 },
    };
  });
  if (hidePositions) placeHiddenFighters(fighters, Math.random);
  const bots = players.filter(player => player.bot).map(({ id }) => ({ id, direction: zero, aim: null, nextDecision: 0 }));
  return { phase: "aiming", round: 1, elapsed: 0, fighters, bots, volley: null, lockSeconds, hidePositions, roundRevealed: false };
}

function placeHiddenFighters(fighters: Fighter[], random: () => number) {
  const cells = [0, 1, 2, 3, 4, 5, 6, 7, 8];
  const width = court.width / 3;
  const height = court.height / 3;
  for (const fighter of fighters) {
    if (!fighter.alive) continue;
    const cell = cells.splice(Math.floor(random() * cells.length), 1)[0];
    fighter.position = {
      x: (cell % 3 + 0.25 + random() * 0.5) * width,
      y: (Math.floor(cell / 3) + 0.25 + random() * 0.5) * height,
    };
  }
}

export function movePosition(position: Vector, direction: Vector, seconds: number) {
  const velocity = limitVector(direction);
  const distance = 158 * seconds;
  return {
    x: clamp(position.x + velocity.x * distance, court.radius, court.width - court.radius),
    y: clamp(position.y + velocity.y * distance, court.radius, court.height - court.radius),
  };
}

function updateFighters(match: Match, inputs: ReadonlyMap<number, MatchInput>, seconds: number, random: () => number) {
  for (const fighter of match.fighters) {
    const input = inputs.get(fighter.id);
    if (!fighter.alive || !input) continue;
    fighter.position = movePosition(fighter.position, input.move, seconds);
    if (input.aim !== null) fighter.aim = input.aim;
  }
  for (const bot of match.bots) {
    const fighter = match.fighters.find(player => player.id === bot.id);
    if (!fighter?.alive) continue;
    decideBot(bot, fighter, match.hidePositions ? null : match.fighters, match.elapsed, random);
    fighter.position = movePosition(fighter.position, bot.direction, seconds);
    fighter.aim = bot.aim;
  }
}

function advancePhase(match: Match, random: () => number) {
  switch (match.phase) {
    case "aiming":
      match.phase = "locked";
      break;
    case "locked": {
      const volley = resolveVolley(match.fighters);
      for (const fighter of match.fighters) {
        if (volley.eliminated.has(fighter.id)) fighter.alive = false;
      }
      match.volley = volley;
      match.roundRevealed = true;
      match.phase = "reveal";
      break;
    }
    case "reveal":
      match.phase = "aftermath";
      break;
    case "aftermath":
      if (match.volley?.outcome.kind !== "continue") {
        match.phase = "finished";
        break;
      }
      match.phase = "aiming";
      match.round++;
      match.volley = null;
      match.roundRevealed = false;
      if (match.hidePositions) placeHiddenFighters(match.fighters, random);
      for (const fighter of match.fighters) fighter.aim = null;
      for (const bot of match.bots) bot.nextDecision = 0;
      break;
  }
  match.elapsed = 0;
}

export function advanceMatch(match: Match, input: MatchInput, seconds: number, random = Math.random) {
  advanceRosterMatch(match, new Map([[localPlayerId, input]]), seconds, random);
}

export function remainingSeconds(match: Match) {
  if (match.phase === "finished") return 0;
  const duration = match.phase === "locked" ? match.lockSeconds : roundDuration[match.phase];
  return duration - match.elapsed;
}

export function advanceRosterMatch(match: Match, inputs: ReadonlyMap<number, MatchInput>, seconds: number, random = Math.random) {
  while (seconds > 0 && match.phase !== "finished") {
    const remaining = remainingSeconds(match);
    const step = Math.min(seconds, remaining, 1 / 60);
    if (match.phase === "aiming") updateFighters(match, inputs, step, random);
    match.elapsed += step;
    seconds -= step;
    if (remaining - step < 1e-9) advancePhase(match, random);
  }
}

export function forfeitMatch(match: Match, playerId: number) {
  const fighter = match.fighters.find(player => player.id === playerId);
  if (!fighter?.alive || match.phase === "finished" || (match.volley && match.volley.outcome.kind !== "continue")) return;

  fighter.alive = false;
  const survivors = match.fighters.filter(player => player.alive);
  if (survivors.length > 1) return;

  match.volley = {
    shots: match.volley?.shots ?? [],
    eliminated: new Set([...(match.volley?.eliminated ?? []), playerId]),
    outcome: survivors.length ? { kind: "win", winnerId: survivors[0].id, reason: "forfeit" } : { kind: "draw" },
  };
  match.phase = "finished";
}
