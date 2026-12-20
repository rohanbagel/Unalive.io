import { zero } from "../game/arena";
import { advanceRosterMatch, createRosterMatch, forfeitMatch, remainingSeconds, type MatchInput, type MatchPlayer } from "../game/match";
import { publicMatchView, type MatchSession } from "../game/match-view";
import { hostId } from "./lobby";
import type { ClientMessage } from "./protocol";

const inputExpiryMs = 300;
const aimWindowSeconds = 0.9;

type Movement = Extract<ClientMessage, { type: "move" }>;
type FinalAim = Extract<ClientMessage, { type: "aim" }>;

export class HostMatch {
  private match;
  private view;
  private lastTick: number;
  private localInput = { input: { move: zero, aim: null } as MatchInput, at: -Infinity };
  private moving = new Map<number, { message: Movement; at: number }>();
  private submitted = new Set<number>();

  readonly session: MatchSession = {
    playerId: hostId,
    online: true,
    view: () => this.view,
    aim: () => this.match.fighters.find(fighter => fighter.id === hostId)?.aim ?? null,
    step: (input, _seconds, now) => { this.localInput = { input, at: now }; },
  };

  constructor(readonly id: number, roster: readonly MatchPlayer[], now: number, hidePositions = false) {
    this.match = createRosterMatch(roster, { lockSeconds: aimWindowSeconds, hidePositions });
    this.view = publicMatchView(this.match, hostId);
    this.lastTick = now;
  }

  advance(now: number) {
    if (this.match.phase === "finished") return false;
    const elapsed = Math.max(0, (now - this.lastTick) / 1000);
    const seconds = Math.min(0.1, elapsed);
    this.lastTick = now;

    const inputs = new Map<number, MatchInput>();
    if (now - this.localInput.at <= inputExpiryMs) inputs.set(hostId, this.localInput.input);
    for (const [id, { message, at }] of this.moving) {
      if (now - at <= inputExpiryMs) inputs.set(id, { move: message.direction, aim: null });
    }

    const { phase, round } = this.match;
    if (phase === "aiming" && elapsed > seconds) {
      this.match.elapsed += Math.min(elapsed - seconds, Math.max(0, remainingSeconds(this.match) - seconds));
    }
    advanceRosterMatch(this.match, inputs, seconds);
    if (this.match.phase !== phase || this.match.round !== round) {
      this.moving.clear();
      this.submitted.clear();
      this.localInput = { input: { move: zero, aim: null }, at: -Infinity };
    }
    this.view = publicMatchView(this.match, hostId);
    return this.match.phase !== phase || this.match.round !== round;
  }

  takeMovement(id: number, message: Movement, now: number) {
    if (this.match.phase !== "aiming" || !this.validPlayer(id, message)) return false;
    const previous = this.moving.get(id)?.message.sequence ?? 0;
    if (message.sequence <= previous) return false;
    this.moving.set(id, { message, at: now });
    return true;
  }

  takeAim(id: number, message: FinalAim) {
    if (this.match.phase !== "locked" || !this.validPlayer(id, message) || this.submitted.has(id)) return false;
    const fighter = this.match.fighters.find(fighter => fighter.id === id);
    if (!fighter) return false;
    this.submitted.add(id);
    fighter.aim = message.angle;
    return true;
  }

  private validPlayer(id: number, message: Movement | FinalAim) {
    return id !== hostId && message.matchId === this.id && message.round === this.match.round &&
      this.match.fighters.some(fighter => fighter.id === id && fighter.alive);
  }

  viewFor(viewerId: number | null) {
    return this.view.positionsHidden ? publicMatchView(this.match, viewerId) : this.view;
  }

  forfeit(id: number) {
    this.moving.delete(id);
    forfeitMatch(this.match, id);
    this.view = publicMatchView(this.match, hostId);
  }
}
