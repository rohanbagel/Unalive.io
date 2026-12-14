import { advanceMatch, createMatch, localPlayerId, remainingSeconds, type BotCount, type Match, type MatchInput, type Phase } from "./match";
import type { Fighter, Volley } from "./volley";

export type MatchView = {
  phase: Phase;
  round: number;
  remaining: number;
  fighters: Omit<Fighter, "aim">[];
  volley: (Omit<Volley, "eliminated"> & { eliminated: number[] }) | null;
};

export type MatchSession = {
  playerId: number | null;
  online: boolean;
  view: () => MatchView;
  step: (input: MatchInput, seconds: number, now: number) => void;
  aim: () => number | null;
};

export function publicMatchView(match: Match): MatchView {
  const volley = match.volley;
  return {
    phase: match.phase,
    round: match.round,
    remaining: remainingSeconds(match),
    fighters: match.fighters.map(({ id, name, alive, position }) => ({ id, name, alive, position })),
    volley: volley && { shots: volley.shots, outcome: volley.outcome, eliminated: [...volley.eliminated] },
  };
}

export function practiceSession(name: string, botCount: BotCount): MatchSession {
  const match = createMatch(name, botCount);
  let view = publicMatchView(match);
  return {
    playerId: localPlayerId,
    online: false,
    view: () => view,
    aim: () => match.fighters[localPlayerId].aim,
    step(input, seconds) {
      advanceMatch(match, input, seconds);
      view = publicMatchView(match);
    },
  };
}
