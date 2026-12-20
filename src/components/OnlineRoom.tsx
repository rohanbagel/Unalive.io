"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { colors } from "../game/court-art";
import { GuestRoom } from "../multiplayer/guest-room";
import { HostRoom } from "../multiplayer/host-room";
import { capacity, hostId } from "../multiplayer/lobby";
import { inviteUrl } from "../multiplayer/room-code";
import type { RoomRequest } from "../multiplayer/room-state";
import { ArenaMatch } from "./ArenaMatch";
import { ConfirmLeave } from "./ConfirmLeave";

type Props = { request: RoomRequest; onBack: () => void };

export function OnlineRoom({ request, onBack }: Props) {
  const [room, setRoom] = useState<HostRoom | GuestRoom | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const active = request.role === "host" ? new HostRoom(request) : new GuestRoom(request.name, request.code);
    setRoom(active);
    const leave = (event: PageTransitionEvent) => { if (!event.persisted) active.close(); };
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      active.close();
    };
  }, [attempt, request]);

  if (!room) return <main className="opening-arena" role="status">Opening room…</main>;
  return <RoomScreen key={attempt} room={room} onBack={onBack} onRetry={() => setAttempt(value => value + 1)} />;
}

function RoomScreen({ room, onBack, onRetry }: { room: HostRoom | GuestRoom; onBack: () => void; onRetry: () => void }) {
  const state = useSyncExternalStore(room.subscribe, room.snapshot);
  const title = useRef<HTMLHeadingElement>(null);
  const [confirmClose, setConfirmClose] = useState(false);

  useEffect(() => {
    if (!state.match) title.current?.focus({ preventScroll: true });
  }, [state.match, state.status]);

  function exit() {
    room.close();
    onBack();
  }

  if (state.match) {
    return <ArenaMatch key={state.match.id} session={state.match.session} onLeave={exit} onRematch={() => room.returnToLobby()} />;
  }

  const host = room instanceof HostRoom ? room : null;
  const guest = room instanceof GuestRoom ? room : null;
  const local = state.members.find(member => member.id === state.playerId);
  const count = state.members.length;
  const canStart = count >= 2 && state.members.every(member => member.ready);
  const status = state.status === "connecting" ? (host ? "Creating room…" : "Joining room…") :
    (state.status === "failed" ? "Couldn’t connect" : "Room closed");

  return (
    <main className="menu-screen" aria-labelledby="room-title">
      <div className="menu-column room-menu">
        <div className="practice-nav"><button className="button button-quiet" type="button" onClick={() => {
          if (host && state.status === "lobby" && (count > 1 || state.spectators > 0)) setConfirmClose(true);
          else exit();
        }}>{state.status === "lobby" ? (host ? "Close room" : "Leave room") : "Back"}</button><span translate="no">unalive.io</span></div>

        {state.status !== "lobby" ? (
          <>
            <h1 id="room-title" ref={title} tabIndex={-1}>{status}</h1>
            {state.error && <p role="alert" className="room-error">{state.error}</p>}
            {state.status !== "connecting" && <button className="button button-primary" type="button" onClick={onRetry}>{host ? "Create new room" : "Try again"}</button>}
          </>
        ) : (
          <>
            <header>
              <h1 id="room-title" ref={title} tabIndex={-1}>{state.mode === "duel" ? "Private 1v1" : "Private group"}</h1>
              {state.hidePositions && <p>Opponent positions stay hidden until the volley.</p>}
            </header>
            <Invite code={state.code} />

            <section className="roster" aria-labelledby="room-roster-title">
              <div className="room-roster-title"><h2 id="room-roster-title">In the arena</h2><span aria-live="polite">{count} of {capacity(state.mode)} players</span></div>
              <ol>
                {state.members.map(member => (
                  <li key={member.id}>
                    <span className="roster-dot" style={{ background: colors.players[member.id] }} aria-hidden="true">{member.id + 1}</span>
                    <span className="roster-name" dir="auto">{member.name}{member.id === state.playerId && <span className="room-you"> (you)</span>}</span>
                    <div className="room-member-actions">
                      <span className="roster-role">{member.bot ? "Bot" : member.id === hostId ? "Host" : member.ready ? "Ready" : "Not ready"}</span>
                      {host && member.id !== hostId && <button className="button button-quiet" type="button" aria-label={`Remove ${member.name}`} onClick={() => {
                        if (member.bot) host.removeBot(member.id);
                        else host.removeGuest(member.id);
                      }}>Remove</button>}
                    </div>
                  </li>
                ))}
              </ol>
              {state.spectators > 0 && <p className="room-spectators">{state.spectators} watching</p>}
            </section>

            {host && (
              <div className="room-actions">
                <button className="button button-primary" type="button" disabled={!canStart} aria-describedby={!canStart ? "room-status" : undefined} onClick={() => host.start()}>Start match</button>
                {state.mode === "group" && count < capacity(state.mode) && <button className="button button-secondary" type="button" onClick={() => host.addBot()}>Add bot</button>}
                {!canStart && <p id="room-status" role="status">{count < 2 ? "Invite someone to start." : "Waiting for everyone to get ready."}</p>}
              </div>
            )}

            {guest && state.playerId !== null && (
              <div className="room-actions">
                <button className="button button-primary" type="button" disabled={!local || state.waitingForHost} onClick={() => guest.setReady(!local?.ready)}>{local?.ready && !state.waitingForHost ? "Cancel ready" : "Ready"}</button>
                <p role="status">{state.waitingForHost ? "Waiting for the host to reopen the lobby." : local?.ready ? "The host can start when everyone is ready." : "Tell the host when you’re ready."}</p>
              </div>
            )}
            {guest && state.playerId === null && <p role="status">You’re watching this room. The next match opens here.</p>}
          </>
        )}
      </div>
      {confirmClose && <ConfirmLeave title="Close room?" detail="Everyone in this room will be disconnected." action="Close room"
        onCancel={() => setConfirmClose(false)} onLeave={exit} />}
    </main>
  );
}

function Invite({ code }: { code: string }) {
  const [copy, setCopy] = useState<"copied" | "manual" | null>(null);
  const fallback = useRef<HTMLInputElement>(null);
  const link = inviteUrl(window.location.origin, code);

  useEffect(() => {
    if (copy === "manual") { fallback.current?.focus(); fallback.current?.select(); }
    if (copy !== "copied") return;
    const timer = window.setTimeout(() => setCopy(null), 2200);
    return () => window.clearTimeout(timer);
  }, [copy]);

  return (
    <div className="invite-block">
      <div className="invite-code"><span>Room code</span><output translate="no">{code}</output></div>
      <button className="button button-secondary" type="button" aria-label="Copy invite" onClick={async () => {
        try {
          await navigator.clipboard.writeText(link);
          setCopy("copied");
        } catch {
          setCopy("manual");
          fallback.current?.select();
        }
      }}>{copy === "copied" ? "Copied" : "Copy invite"}</button>
      <p className="sr-only" role="status">{copy === "copied" ? "Invite copied." : ""}</p>
      {copy === "manual" && <label className="entry-field invite-feedback">Copy this invite link<input ref={fallback} value={link} readOnly translate="no" /></label>}
    </div>
  );
}
