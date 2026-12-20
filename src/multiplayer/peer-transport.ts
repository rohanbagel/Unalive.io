import { Peer, SerializationType, type DataConnection, type PeerOptions } from "peerjs";
import { loadIceServers } from "./ice-config";
import { maxPacketLength, roomChannel, type ClientMessage, type HostMessage } from "./protocol";
import { createRoomCode, roomPeerId } from "./room-code";

const handshakeMs = 12_000;
const softBufferLimit = 8_192;
const hardBufferLimit = 65_536;

export class PeerFailure extends Error {
  constructor(readonly reason: string) {
    super(reason);
  }
}

export function connectionErrorMessage(error: unknown, fallback: string) {
  if (error instanceof PeerFailure && error.reason === "browser-incompatible") {
    return "This browser can’t open WebRTC data channels. Try another browser or play bots.";
  }
  return fallback;
}

export function signalingOptions(): PeerOptions | undefined {
  const host = process.env.NEXT_PUBLIC_PEER_HOST;
  if (!host) return undefined;
  const secure = process.env.NEXT_PUBLIC_PEER_SECURE !== "false";
  return {
    host, secure,
    port: Number(process.env.NEXT_PUBLIC_PEER_PORT ?? (secure ? 443 : 80)),
    path: process.env.NEXT_PUBLIC_PEER_PATH || "/",
    ...(host === "127.0.0.1" ? { config: { iceServers: [] } } : {}),
  };
}

async function connectionOptions(signal: AbortSignal): Promise<PeerOptions> {
  if (typeof window.RTCPeerConnection?.prototype.createDataChannel !== "function") {
    throw new PeerFailure("browser-incompatible");
  }
  const options = signalingOptions() ?? {};
  const iceServers = await loadIceServers(signal);
  if (signal.aborted) throw new PeerFailure("canceled");
  if (!iceServers) return options;
  return { ...options, config: { ...options.config, iceServers } };
}

function registered(peer: Peer, signal: AbortSignal) {
  return new Promise<Peer>((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timeout);
      signal.removeEventListener("abort", abort);
      peer.off("open", opened);
      peer.off("error", failed);
    };
    const abort = () => finish(new PeerFailure("canceled"));
    const failed = (error: { type: string }) => finish(new PeerFailure(error.type));
    const opened = () => { cleanup(); resolve(peer); };
    const finish = (error: PeerFailure) => {
      cleanup();
      peer.destroy();
      reject(error);
    };
    const timeout = setTimeout(() => finish(new PeerFailure("timeout")), handshakeMs);
    peer.on("open", opened);
    peer.on("error", failed);
    signal.addEventListener("abort", abort, { once: true });
    if (signal.aborted) abort();
  });
}

export async function registerRoom(signal: AbortSignal, onConnection: (connection: DataConnection) => void) {
  const options = await connectionOptions(signal);
  for (let attempt = 0; attempt < 4; attempt++) {
    if (signal.aborted) throw new PeerFailure("canceled");
    const code = createRoomCode();
    const peer = new Peer(roomPeerId(code), options);
    peer.on("connection", onConnection);
    try {
      await registered(peer, signal);
      return { code, peer };
    } catch (error) {
      if (!(error instanceof PeerFailure) || error.reason !== "unavailable-id") throw error;
    }
  }
  throw new PeerFailure("unavailable-id");
}

export async function registerGuest(signal: AbortSignal) {
  const options = await connectionOptions(signal);
  return registered(new Peer(options), signal);
}

export function connectToRoom(peer: Peer, code: string) {
  return peer.connect(roomPeerId(code), { label: roomChannel, reliable: true, serialization: SerializationType.None });
}

type LinkHandlers = { data: (raw: unknown) => void; opened: () => void; closed: () => void };

export function bindLink(connection: DataConnection, handlers: LinkHandlers) {
  let closed = false;
  let timeout: ReturnType<typeof setTimeout>;
  function opened() {
    clearTimeout(timeout);
    handlers.opened();
  }

  function close() {
    if (closed) return;
    closed = true;
    clearTimeout(timeout);
    connection.off("data", handlers.data);
    connection.off("open", opened);
    connection.off("close", close);
    connection.off("error", close);
    connection.close();
    handlers.closed();
  }

  timeout = setTimeout(close, handshakeMs);
  connection.on("data", handlers.data);
  connection.on("open", opened);
  connection.on("close", close);
  connection.on("error", close);
  if (connection.open) queueMicrotask(() => { if (!closed) opened(); });

  return {
    close,
    send(message: ClientMessage | HostMessage, expendable = false) {
      if (closed || !connection.open) return false;
      const channel = connection.dataChannel;
      if (!channel || channel.readyState !== "open") return false;
      if (channel.bufferedAmount >= hardBufferLimit) {
        close();
        return false;
      }
      if (expendable && channel.bufferedAmount >= softBufferLimit) return false;

      const raw = JSON.stringify(message);
      if (raw.length > maxPacketLength) return false;
      try {
        channel.send(raw);
        return true;
      } catch {
        close();
        return false;
      }
    },
  };
}

export type RoomLink = ReturnType<typeof bindLink>;

export function restoreSignaling(peer: Peer) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let attempts = 0;
  const onOpen = () => { attempts = 0; clearTimeout(timer); };
  const onDisconnect = () => {
    if (peer.destroyed || attempts >= 3) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (peer.destroyed || !peer.disconnected) return;
      attempts++;
      peer.reconnect();
      onDisconnect();
    }, 1000 * 2 ** attempts);
  };
  peer.on("open", onOpen);
  peer.on("disconnected", onDisconnect);
  return () => {
    clearTimeout(timer);
    peer.off("open", onOpen);
    peer.off("disconnected", onDisconnect);
  };
}
