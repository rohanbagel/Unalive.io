import type { Peer } from "peerjs";
import { playerName } from "../game/players";
import { RoomClock } from "./clock";
import { GuestMatch } from "./guest-match";
import { bindLink, connectToRoom, connectionErrorMessage, registerGuest, restoreSignaling, type RoomLink } from "./peer-transport";
import { decodeHostMessage, protocolVersion, type HostMessage, type Rejection } from "./protocol";
import { RoomStore } from "./room-state";

const silenceMs = 12_000;

const rejectionCopy: Record<Rejection, string> = {
  full: "Room is full. Ask the host if there’s a spot.",
  playing: "A match is in progress. Ask the host when the next lobby opens.",
  version: "This room uses a different game version. Reload and try the invite again.",
  removed: "The host removed you from this room.",
};

export class GuestRoom extends RoomStore {
  private abort = new AbortController();
  private peer?: Peer;
  private link?: RoomLink;
  private stopSignaling?: () => void;
  private heartbeat?: ReturnType<typeof setInterval>;
  private lastSeen = 0;
  private disposed = false;
  private clock = new RoomClock();
  private nextPing = 0;
  private ping: { id: number; sent: number } | null = null;
  private running: GuestMatch | null = null;
  private lastMatch = 0;

  constructor(name: string, code: string) {
    super({ role: "guest", name, code });
    void this.connect(playerName(name), code);
  }

  private async connect(name: string, code: string) {
    try {
      const peer = await registerGuest(this.abort.signal);
      if (this.disposed) { peer.destroy(); return; }
      this.peer = peer;
      this.stopSignaling = restoreSignaling(peer);
      peer.on("error", error => {
        if (this.snapshot().status === "connecting" && error.type === "peer-unavailable") {
          this.fail("Room not found. Check the code or ask the host for a new invite.");
        }
      });

      this.lastSeen = performance.now();
      this.link = bindLink(connectToRoom(peer, code), {
        opened: () => { this.link?.send({ type: "hello", version: protocolVersion, name, supportsHiddenPositions: true }); },
        data: raw => this.receive(raw),
        closed: () => this.disconnected(),
      });
      this.heartbeat = setInterval(() => this.poll(), 1000);
    } catch (error) {
      if (!this.disposed) this.fail(connectionErrorMessage(error, "Couldn’t connect. Check the code and your connection, then try again."));
    }
  }

  private receive(raw: unknown) {
    const message = decodeHostMessage(raw);
    if (!message || this.disposed) return;
    const now = performance.now();
    this.lastSeen = now;
    const state = this.snapshot();

    switch (message.type) {
      case "welcome":
        if (state.status === "connecting") {
          this.update({ playerId: message.playerId, mode: message.mode, status: "lobby", hidePositions: message.hidePositions === true });
          this.poll();
        }
        break;
      case "roster":
        if (state.status === "lobby") this.update({ members: message.members, spectators: message.spectators });
        break;
      case "pong":
        if (this.ping?.id === message.id) this.clock.sample(this.ping.sent, now, message.hostTime);
        break;
      case "frame":
        if (state.status === "lobby") this.receiveFrame(message, state.playerId, now);
        break;
      case "lobby":
        if (message.afterMatch === this.lastMatch) {
          this.running = null;
          this.update({ match: null, waitingForHost: false });
        }
        break;
      case "rejected":
        this.fail(rejectionCopy[message.reason]);
        break;
      case "closed":
        this.disconnected("The host closed this room. Create a room or use a new invite.");
        break;
    }
  }

  private receiveFrame(frame: Extract<HostMessage, { type: "frame" }>, id: number | null, now: number) {
    const { phase, positionsHidden, fighters } = frame.view;
    if (this.snapshot().hidePositions && (phase === "aiming" || phase === "locked") && !positionsHidden) return;
    if (positionsHidden && fighters.some(fighter => fighter.id !== id && fighter.position !== null)) return;
    if (frame.matchId > this.lastMatch) {
      if (id !== null && !fighters.some(fighter => fighter.id === id)) return;
      this.lastMatch = frame.matchId;
      this.running = new GuestMatch(id, frame, now, this.clock, (message, expendable) => this.link?.send(message, expendable) ?? false);
      this.update({ match: { id: frame.matchId, session: this.running.session }, waitingForHost: false });
    } else if (frame.matchId === this.lastMatch) {
      this.running?.receive(frame, now);
    }
  }

  private poll() {
    const now = performance.now();
    if (now - this.lastSeen > silenceMs) { this.disconnected(); return; }
    if (this.snapshot().status === "lobby") {
      this.ping = { id: ++this.nextPing, sent: now };
      this.link?.send({ type: "ping", id: this.ping.id }, true);
    }
  }

  setReady(ready: boolean) {
    if (this.snapshot().playerId !== null && !this.running && !this.snapshot().waitingForHost) this.link?.send({ type: "ready", ready });
  }

  returnToLobby() {
    if (this.running?.session.view().phase !== "finished") return;
    this.running = null;
    this.update({ match: null, waitingForHost: true });
  }

  private disconnected(error = "The connection to the host ended. Try the invite again or create a room.") {
    if (this.disposed) return;
    if (this.snapshot().status === "connecting") {
      this.fail("Couldn’t reach the room. Check the code or ask the host for a fresh invite.");
    } else {
      this.dispose();
      this.update({ status: "closed", error, match: null });
    }
  }

  private fail(error: string) {
    this.dispose();
    this.update({ status: "failed", error, match: null });
  }

  private dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.abort.abort();
    clearInterval(this.heartbeat);
    this.stopSignaling?.();
    this.link?.close();
    this.peer?.destroy();
  }

  close() {
    if (!this.disposed) this.link?.send({ type: "leave" });
    this.dispose();
  }
}
