import type { DataConnection, Peer } from "peerjs";
import { HostMatch } from "./host-match";
import { LobbyRoster, maxSpectators } from "./lobby";
import { bindLink, connectionErrorMessage, registerRoom, restoreSignaling, type RoomLink } from "./peer-transport";
import { decodeClientMessage, protocolVersion, roomChannel, type HostMessage, type Rejection } from "./protocol";
import { RoomStore, type RoomRequest } from "./room-state";

type Guest = {
  link: RoomLink;
  id: number | null | undefined;
  deadline: number;
  closeAt?: number;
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
  private allowSpectators: boolean;

  constructor(request: Extract<RoomRequest, { role: "host" }>) {
    super(request);
    this.roster = new LobbyRoster(request.mode, request.name);
    this.allowSpectators = request.mode === "group" && request.allowSpectators;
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
    } catch (error) {
      if (!this.disposed) this.end("failed", connectionErrorMessage(error, "Couldn’t create a room. Try again in a moment."));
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
      id: undefined, deadline: now + silenceMs, lastSeen: now, messageCount: 0, messageWindow: now,
    };
    this.guests.add(guest);
  }

  private reject(guest: Guest, reason: Rejection) {
    guest.link.send({ type: "rejected", reason });
    // Let the rejection reach the guest before closing its channel.
    guest.closeAt = performance.now() + 500;
  }

  private receive(guest: Guest, raw: unknown) {
    if (guest.closeAt !== undefined) return;
    const now = performance.now();
    if (now - guest.messageWindow >= 1000) {
      guest.messageWindow = now;
      guest.messageCount = 0;
    }
    if (++guest.messageCount > 110) { guest.link.close(); return; }
    const message = decodeClientMessage(raw);
    if (!message) return;
    guest.lastSeen = now;

    if (guest.id === undefined) {
      if (message.type !== "hello") return;
      const { hidePositions } = this.snapshot();
      if (message.version !== protocolVersion || (hidePositions && !message.supportsHiddenPositions)) return this.reject(guest, "version");
      let id: number | null = null;
      if (this.running) {
        if (!this.allowSpectators) return this.reject(guest, "playing");
        if (this.spectatorCount() >= maxSpectators) return this.reject(guest, "full");
      } else {
        id = this.roster.addGuest(message.name);
        if (id === null) return this.reject(guest, "full");
      }
      guest.id = id;
      guest.link.send({ type: "welcome", mode: this.roster.mode, playerId: id, ...(hidePositions && { hidePositions: true }) });
      this.publishRoster();
      if (id === null && this.running) this.sendFrameTo(guest, now);
      return;
    }

    switch (message.type) {
      case "ready":
        if (guest.id !== null && !this.running && this.roster.setReady(guest.id, message.ready)) this.publishRoster();
        break;
      case "ping":
        guest.link.send({ type: "pong", id: message.id, hostTime: now });
        break;
      case "move":
        if (guest.id !== null) this.running?.takeMovement(guest.id, message, now);
        break;
      case "aim":
        if (guest.id !== null) this.running?.takeAim(guest.id, message);
        break;
      case "leave":
        guest.link.close();
        break;
    }
  }

  private disconnect(guest: Guest) {
    if (!this.guests.delete(guest) || this.disposed || guest.id === undefined) return;
    if (guest.id !== null) {
      this.roster.remove(guest.id);
      this.running?.forfeit(guest.id);
      if (this.running) this.publishFrame(performance.now(), false);
    }
    this.publishRoster();
  }

  private broadcast(message: HostMessage, expendable = false) {
    for (const guest of [...this.guests]) {
      if (guest.id !== undefined) guest.link.send(message, expendable);
    }
  }

  private publishRoster() {
    this.idleSince = performance.now();
    const members = this.roster.members();
    const spectators = this.spectatorCount();
    this.update({ members, spectators });
    this.broadcast({ type: "roster", members, spectators });
  }

  private spectatorCount() {
    return [...this.guests].filter(guest => guest.id === null).length;
  }

  private frame(match: HostMatch, viewerId: number | null, sequence: number, now: number): Extract<HostMessage, { type: "frame" }> {
    return { type: "frame", matchId: match.id, sequence, sentAt: now, view: match.viewFor(viewerId) };
  }

  private sendFrameTo(guest: Guest, now: number) {
    if (this.running && guest.id !== undefined) guest.link.send(this.frame(this.running, guest.id, ++this.frameNumber, now));
  }

  private publishFrame(now: number, expendable: boolean) {
    const match = this.running;
    if (!match) return;
    this.lastFrame = now;
    const sequence = ++this.frameNumber;
    const deliveries = [...this.guests].flatMap(({ link, id }) => id === undefined ? [] : [{ link, frame: this.frame(match, id, sequence, now) }]);
    for (const { link, frame } of deliveries) link.send(frame, expendable);
  }

  private tick() {
    const now = performance.now();
    for (const guest of this.guests) {
      const overdue = guest.closeAt !== undefined ? now > guest.closeAt :
        guest.id === undefined ? now > guest.deadline : now - guest.lastSeen > silenceMs;
      if (overdue) guest.link.close();
    }

    const match = this.running;
    if (!match) {
      if (!this.guests.size && now - this.idleSince > idleRoomMs) this.end("closed", "This room expired. Create a new one to play.");
      return;
    }
    if (match.session.view().phase === "finished") {
      if (!this.guests.size && now - this.idleSince > idleRoomMs) this.end("closed", "This room expired. Create a new one to play.");
      return;
    }

    const changed = match.advance(now);
    if (changed && match.session.view().phase === "finished") this.idleSince = now;
    if (changed || now - this.lastFrame >= frameMs) this.publishFrame(now, !changed);
  }

  start() {
    if (this.disposed || this.running || !this.roster.canStart()) return;
    const now = performance.now();
    const match = new HostMatch(++this.matchNumber, this.roster.members(), now, this.snapshot().hidePositions);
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

  removeGuest(id: number) {
    if (this.running) return;
    const guest = [...this.guests].find(guest => guest.id === id);
    if (!guest) return;
    this.reject(guest, "removed");
    guest.id = undefined;
    if (this.roster.remove(id)) this.publishRoster();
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
