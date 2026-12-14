import { botNames } from "../game/match";
import { maxPlayers, playerName } from "../game/players";

export type RoomMode = "duel" | "group";
export type Member = { id: number; name: string; ready: boolean; bot: boolean };
export const hostId = 0;
export const maxSpectators = 2;

export function capacity(mode: RoomMode) {
  return mode === "duel" ? 2 : maxPlayers;
}

export class LobbyRoster {
  private seats = new Map<number, Member>();

  constructor(readonly mode: RoomMode, hostName: string) {
    this.seats.set(hostId, { id: hostId, name: playerName(hostName), ready: true, bot: false });
  }

  members() {
    return [...this.seats.values()].sort((a, b) => a.id - b.id);
  }

  addGuest(name: string) {
    const id = this.openSeat();
    if (id === null) return null;
    this.seats.set(id, { id, name: playerName(name), ready: false, bot: false });
    return id;
  }

  addBot() {
    if (this.mode !== "group") return null;
    const id = this.openSeat();
    if (id === null) return null;
    this.seats.set(id, { id, name: botNames[id - 1], ready: true, bot: true });
    return id;
  }

  private openSeat() {
    for (let id = 1; id < capacity(this.mode); id++) {
      if (!this.seats.has(id)) return id;
    }
    return null;
  }

  remove(id: number) {
    return id !== hostId && this.seats.delete(id);
  }

  setReady(id: number, ready: boolean) {
    const member = this.seats.get(id);
    if (!member || member.bot || member.id === hostId || member.ready === ready) return false;
    this.seats.set(id, { ...member, ready });
    return true;
  }

  canStart() {
    return this.seats.size >= 2 && this.members().every(member => member.ready);
  }

  resetReadiness() {
    for (const member of this.seats.values()) this.setReady(member.id, false);
  }
}
