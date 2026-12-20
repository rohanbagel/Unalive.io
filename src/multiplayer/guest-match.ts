import { clamp, zero, type Vector } from "../game/arena";
import { movePosition, type MatchInput } from "../game/match";
import type { MatchSession, MatchView } from "../game/match-view";
import type { RoomClock } from "./clock";
import type { ClientMessage, HostMessage } from "./protocol";

type Frame = Extract<HostMessage, { type: "frame" }>;
const movementIntervalMs = 50;
const blendSeconds = 0.075;

export class GuestMatch {
  private server: Frame;
  private drawn: MatchView;
  private heardAt: number;
  private lockAt: number;
  private angle: number | null = null;
  private inputSequence = 0;
  private submittedRound = 0;
  private locallyLockedRound = 0;
  private sentMovementAt = -Infinity;
  private sentDirection: Vector = zero;

  readonly session: MatchSession;

  constructor(readonly playerId: number | null, first: Frame, receivedAt: number, private clock: RoomClock, private send: (message: ClientMessage, expendable?: boolean) => boolean) {
    this.server = first;
    this.drawn = first.view;
    this.heardAt = receivedAt;
    this.lockAt = this.deadline(first, receivedAt);
    this.session = {
      playerId, online: true,
      view: () => this.drawn,
      aim: () => this.angle,
      step: (input, seconds, now) => this.advance(input, seconds, now),
    };
    this.submitIfLocked();
  }

  private deadline(frame: Frame, now: number) {
    return now + frame.view.remaining * 1000 - this.clock.transit(frame.sentAt, now);
  }

  receive(frame: Frame, now: number) {
    if (frame.matchId !== this.server.matchId || frame.sequence <= this.server.sequence) return;
    const previous = this.server.view;
    this.server = frame;
    this.heardAt = now;
    this.lockAt = this.deadline(frame, now);
    if (previous.round !== frame.view.round) {
      this.angle = null;
      this.sentDirection = zero;
      this.sentMovementAt = -Infinity;
    }
    if (previous.phase !== frame.view.phase || previous.round !== frame.view.round) this.drawn = frame.view;
    this.submitIfLocked();
  }

  private submitIfLocked() {
    const { view, matchId } = this.server;
    if (view.phase !== "locked" || this.submittedRound === view.round || !view.fighters.some(fighter => fighter.id === this.playerId && fighter.alive)) return;
    if (this.send({ type: "aim", matchId, round: view.round, angle: this.angle })) this.submittedRound = view.round;
  }

  private advance(input: MatchInput, seconds: number, now: number) {
    const { view, matchId } = this.server;
    if (view.phase !== "aiming") {
      this.drawn = view;
      return;
    }

    const remaining = Math.max(0, (this.lockAt - now) / 1000);
    if (remaining === 0 || this.locallyLockedRound === view.round) {
      this.locallyLockedRound = view.round;
      this.drawn = { ...view, phase: "locked", remaining: 0 };
      return;
    }

    const local = view.fighters.find(fighter => fighter.id === this.playerId);
    if (local?.alive) {
      if (input.aim !== null) this.angle = input.aim;
      const stopped = (this.sentDirection.x || this.sentDirection.y) && !input.move.x && !input.move.y;
      const moving = input.move.x !== 0 || input.move.y !== 0;
      if (stopped || (moving && now - this.sentMovementAt >= movementIntervalMs)) {
        const sent = this.send({ type: "move", matchId, round: view.round, sequence: ++this.inputSequence, direction: input.move }, !stopped);
        this.sentMovementAt = now;
        if (sent) this.sentDirection = input.move;
      }
    }

    const blend = clamp(seconds / blendSeconds, 0, 1);
    this.drawn = {
      ...view,
      remaining,
      fighters: view.fighters.map(fighter => {
        if (!fighter.position) return fighter;
        const origin = this.drawn.fighters.find(previous => previous.id === fighter.id)?.position ?? fighter.position;
        const isLocal = fighter.id === this.playerId && fighter.alive;
        const from = isLocal ? movePosition(origin, input.move, seconds) : origin;
        const to = isLocal ? movePosition(fighter.position, input.move, clamp((now - this.heardAt) / 1000, 0, 0.1)) : fighter.position;
        return { ...fighter, position: { x: from.x + (to.x - from.x) * blend, y: from.y + (to.y - from.y) * blend } };
      }),
    };
  }
}
