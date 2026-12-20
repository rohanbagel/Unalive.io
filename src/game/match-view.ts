import { advanceMatch, createMatch, localPlayerId, remainingSeconds, type BotCount, type Match, type MatchInput, type Phase } from "./match";
import type { Vector } from "./arena";
import type { Fighter, Volley } from "./volley";

export type MatchView = {
  phase: Phase;
  round: number;
  remaining: number;
  fighters: (Omit<Fighter, "aim" | "position"> & { position: Vector | null })[];
  positionsHidden?: true;
  volley: (Omit<Volley, "eliminated"> & { eliminated: number[] }) | null;
};

export type MatchSession = {
  playerId: number | null;
  online: boolean;
  view: () => MatchView;
  step: (input: MatchInput, seconds: number, now: number) => void;
  aim: () => number | null;
};

export function publicMatchView(match: Match, viewerId: number | null = null): MatchView {
  const volley = match.volley;
  const positionsHidden = match.hidePositions && !match.roundRevealed;
  return {
    phase: match.phase,
    round: match.round,
    remaining: remainingSeconds(match),
    ...(positionsHidden && { positionsHidden: true }),
    fighters: match.fighters.map(({ id, name, alive, position }) => ({
      id, name, alive, position: positionsHidden && id !== viewerId ? null : position,
    })),
    volley: volley && { shots: volley.shots, outcome: volley.outcome, eliminated: [...volley.eliminated] },
  };
}

export function practiceSession(name: string, botCount: BotCount, hidePositions = false): MatchSession {
  const match = createMatch(name, botCount, hidePositions);
  let view = publicMatchView(match, localPlayerId);
  return {
    playerId: localPlayerId,
    online: false,
    view: () => view,
    aim: () => match.fighters[localPlayerId].aim,
    step(input, seconds) {
      advanceMatch(match, input, seconds);
      view = publicMatchView(match, localPlayerId);
    },
  };
}
