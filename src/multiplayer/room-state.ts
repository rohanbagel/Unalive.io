import type { MatchSession } from "../game/match-view";
import type { Member, RoomMode } from "./lobby";

export type RoomState = {
  role: "host" | "guest";
  status: "connecting" | "lobby" | "closed" | "failed";
  code: string;
  mode: RoomMode;
  hidePositions: boolean;
  playerId: number | null;
  members: Member[];
  spectators: number;
  match: { id: number; session: MatchSession } | null;
  waitingForHost: boolean;
  error: string;
};

export type RoomRequest =
  | { role: "host"; name: string; mode: RoomMode; allowSpectators: boolean; hidePositions: boolean }
  | { role: "guest"; name: string; code: string };

export class RoomStore {
  private listeners = new Set<() => void>();
  private state: RoomState;

  constructor(request: RoomRequest) {
    const role = request.role;
    this.state = {
      role, status: "connecting", members: [], spectators: 0, match: null, waitingForHost: false, error: "",
      code: role === "host" ? "" : request.code,
      mode: role === "host" ? request.mode : "duel",
      hidePositions: role === "host" && request.hidePositions,
      playerId: role === "host" ? 0 : null,
    };
  }

  readonly snapshot = () => this.state;

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  protected update(changes: Partial<RoomState>) {
    this.state = { ...this.state, ...changes };
    for (const listener of this.listeners) listener();
  }
}
