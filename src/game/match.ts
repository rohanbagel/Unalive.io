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

export type Match = {
  phase: Phase;
  round: number;
  elapsed: number;
  fighters: Fighter[];
  bots: Bot[];
  volley: Volley | null;
};

export function createMatch(name: string, botCount: BotCount): Match {
  const fighters = [name, ...botNames.slice(0, botCount)].map((playerName, id) => {
    const angle = Math.PI / 2 + id / (botCount + 1) * 2 * Math.PI;
    return {
      id, name: playerName, aim: null, alive: true,
      position: { x: court.width / 2 + Math.cos(angle) * 192, y: court.height / 2 + Math.sin(angle) * 255 },
    };
  });
  const bots = fighters.slice(1).map(({ id }) => ({ id, direction: zero, aim: null, nextDecision: 0 }));
  return { phase: "aiming", round: 1, elapsed: 0, fighters, bots, volley: null };
}

function moveFighter(fighter: Fighter, direction: Vector, seconds: number) {
  const velocity = limitVector(direction);
  const distance = 158 * seconds;
  fighter.position.x = clamp(fighter.position.x + velocity.x * distance, court.radius, court.width - court.radius);
  fighter.position.y = clamp(fighter.position.y + velocity.y * distance, court.radius, court.height - court.radius);
}

function updateFighters(match: Match, input: MatchInput, seconds: number, random: () => number) {
  const local = match.fighters[localPlayerId];
  if (local.alive) {
    moveFighter(local, input.move, seconds);
    if (input.aim !== null) local.aim = input.aim;
  }
  for (const bot of match.bots) {
    const fighter = match.fighters[bot.id];
    if (!fighter.alive) continue;
    decideBot(bot, fighter, match.fighters, match.elapsed, random);
    moveFighter(fighter, bot.direction, seconds);
    fighter.aim = bot.aim;
  }
}

function advancePhase(match: Match) {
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
      for (const fighter of match.fighters) fighter.aim = null;
      for (const bot of match.bots) bot.nextDecision = 0;
      break;
  }
  match.elapsed = 0;
}

export function advanceMatch(match: Match, input: MatchInput, seconds: number, random = Math.random) {
  while (seconds > 0 && match.phase !== "finished") {
    const remaining = roundDuration[match.phase] - match.elapsed;
    const step = Math.min(seconds, remaining, 1 / 60);
    if (match.phase === "aiming") updateFighters(match, input, step, random);
    match.elapsed += step;
    seconds -= step;
    if (remaining - step < 1e-9) advancePhase(match);
  }
}
