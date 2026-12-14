import type { DataConnection, Peer } from "peerjs";
import { HostMatch } from "./host-match";
import { LobbyRoster, type RoomMode } from "./lobby";
import { bindLink, registerRoom, restoreSignaling, type RoomLink } from "./peer-transport";
import { decodeClientMessage, protocolVersion, roomChannel, type HostMessage, type Rejection } from "./protocol";
import { RoomStore } from "./room-state";

type Guest = {
  link: RoomLink;
  id: number | null;
  deadline: number;
  lastSeen: number;
  messageCount: number;
  messageWindow: number;
};

const tickMs = 1000 / 30;
const frameMs = 1000 / 15;
const silenceMs = 12_000;
const pendingLimit = 12;
const idleRoomMs = 20 * 60_000;

export class HostRoom extends RoomStore {
  private abort = new AbortController();
  private roster: LobbyRoster;
  private guests = new Set<Guest>();
  private peer?: Peer;
  private stopSignaling?: () => void;
  private timer?: ReturnType<typeof setInterval>;
  private running: HostMatch | null = null;
  private matchNumber = 0;
  private frameNumber = 0;
  private lastFrame = -Infinity;
  private idleSince = performance.now();
  private disposed = false;

  constructor(name: string, mode: RoomMode) {
    super({ role: "host", name, mode });
    this.roster = new LobbyRoster(mode, name);
    void this.register();
  }

  private async register() {
    try {
      const { code, peer } = await registerRoom(this.abort.signal, connection => this.accept(connection));
      if (this.disposed) { peer.destroy(); return; }
      this.peer = peer;
      this.stopSignaling = restoreSignaling(peer);
      this.update({ status: "lobby", code, members: this.roster.members() });
      this.timer = setInterval(() => this.tick(), tickMs);
    } catch {
      if (!this.disposed) this.end("failed", "Couldn’t create a room. Try again in a moment.");
    }
  }

  private accept(connection: DataConnection) {
    if (this.disposed || connection.label !== roomChannel || connection.serialization !== "raw" || this.guests.size >= pendingLimit) {
      connection.close();
      return;
    }

    const now = performance.now();
    const guest: Guest = {
      link: bindLink(connection, {
        opened: () => {},
        data: raw => this.receive(guest, raw),
        closed: () => this.disconnect(guest),
      }),
      id: null, deadline: now + silenceMs, lastSeen: now, messageCount: 0, messageWindow: now,
    };
    this.guests.add(guest);
  }

  private reject(guest: Guest, reason: Rejection) {
    guest.link.send({ type: "rejected", reason });
    // Let the rejection reach the guest before closing its channel.
    guest.deadline = performance.now() + 500;
  }

  private receive(guest: Guest, raw: unknown) {
    const now = performance.now();
    if (now - guest.messageWindow >= 1000) {
      guest.messageWindow = now;
      guest.messageCount = 0;
    }
    if (++guest.messageCount > 110) { guest.link.close(); return; }
    const message = decodeClientMessage(raw);
    if (!message) return;
    guest.lastSeen = now;

    if (guest.id === null) {
      if (message.type !== "hello" || guest.deadline - now <= 500) return;
      if (message.version !== protocolVersion) return this.reject(guest, "version");
      if (this.running) return this.reject(guest, "playing");
      const id = this.roster.addGuest(message.name);
      if (id === null) return this.reject(guest, "full");
      guest.id = id;
      guest.link.send({ type: "welcome", mode: this.roster.mode, playerId: id });
      this.publishRoster();
      return;
    }

    switch (message.type) {
      case "ready":
        if (!this.running && this.roster.setReady(guest.id, message.ready)) this.publishRoster();
        break;
      case "ping":
        guest.link.send({ type: "pong", id: message.id, hostTime: now });
        break;
      case "move":
        this.running?.takeMovement(guest.id, message, now);
        break;
      case "aim":
        this.running?.takeAim(guest.id, message);
        break;
      case "leave":
        guest.link.close();
        break;
    }
  }

  private disconnect(guest: Guest) {
    if (!this.guests.delete(guest) || this.disposed || guest.id === null) return;
    this.roster.remove(guest.id);
    this.running?.forfeit(guest.id);
    if (this.running) this.publishFrame(performance.now(), false);
    this.publishRoster();
  }

  private broadcast(message: HostMessage, expendable = false) {
    for (const guest of [...this.guests]) {
      if (guest.id !== null) guest.link.send(message, expendable);
    }
  }

  private publishRoster() {
    this.idleSince = performance.now();
    const members = this.roster.members();
    this.update({ members });
    this.broadcast({ type: "roster", members });
  }

  private publishFrame(now: number, expendable: boolean) {
    const match = this.running;
    if (!match) return;
    this.lastFrame = now;
    this.broadcast({ type: "frame", matchId: match.id, sequence: ++this.frameNumber, sentAt: now, view: match.session.view() }, expendable);
  }

  private tick() {
    const now = performance.now();
    for (const guest of this.guests) {
      if (guest.id === null ? now > guest.deadline : now - guest.lastSeen > silenceMs) guest.link.close();
    }

    const match = this.running;
    if (!match) {
      if (!this.guests.size && now - this.idleSince > idleRoomMs) this.end("closed", "This room expired. Create a new one to play.");
      return;
    }
    if (match.session.view().phase === "finished") return;

    const changed = match.advance(now);
    if (changed || now - this.lastFrame >= frameMs) this.publishFrame(now, !changed);
  }

  start() {
    if (this.disposed || this.running || !this.roster.canStart()) return;
    const now = performance.now();
    const match = new HostMatch(++this.matchNumber, this.roster.members(), now);
    this.running = match;
    this.frameNumber = 0;
    this.publishFrame(now, false);
    this.update({ match: { id: match.id, session: match.session } });
  }

  returnToLobby() {
    const match = this.running;
    if (!match || match.session.view().phase !== "finished") return;
    this.running = null;
    this.roster.resetReadiness();
    this.broadcast({ type: "lobby", afterMatch: match.id });
    this.update({ match: null });
    this.publishRoster();
  }

  addBot() {
    if (!this.running && this.roster.addBot() !== null) this.publishRoster();
  }

  removeBot(id: number) {
    if (!this.running && this.roster.members().some(member => member.id === id && member.bot) && this.roster.remove(id)) this.publishRoster();
  }

  private end(status: "closed" | "failed", error: string) {
    this.close();
    this.update({ status, error, match: null });
  }

  close() {
    if (this.disposed) return;
    this.disposed = true;
    this.abort.abort();
    clearInterval(this.timer);
    this.stopSignaling?.();
    this.broadcast({ type: "closed" });
    for (const guest of [...this.guests]) guest.link.close();
    this.peer?.destroy();
  }
}
