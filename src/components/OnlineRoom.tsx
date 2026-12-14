"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { colors } from "../game/court-art";
import { GuestRoom } from "../multiplayer/guest-room";
import { HostRoom } from "../multiplayer/host-room";
import { capacity, hostId } from "../multiplayer/lobby";
import { inviteUrl } from "../multiplayer/room-code";
import type { RoomRequest } from "../multiplayer/room-state";
import { ArenaMatch } from "./ArenaMatch";

type Props = { request: RoomRequest; onBack: () => void };

export function OnlineRoom({ request, onBack }: Props) {
  const [room, setRoom] = useState<HostRoom | GuestRoom | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const active = request.role === "host" ? new HostRoom(request.name, request.mode) : new GuestRoom(request.name, request.code);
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
        <div className="practice-nav"><button className="button button-quiet" type="button" onClick={exit}>{state.status === "lobby" ? "Leave room" : "Back"}</button><span translate="no">unalive.io</span></div>

        {state.status !== "lobby" ? (
          <>
            <h1 id="room-title" ref={title} tabIndex={-1}>{status}</h1>
            {state.error && <p role="alert" className="room-error">{state.error}</p>}
            {state.status !== "connecting" && <button className="button button-primary" type="button" onClick={onRetry}>{host ? "Create new room" : "Try again"}</button>}
          </>
        ) : (
          <>
            <header><h1 id="room-title" ref={title} tabIndex={-1}>{state.mode === "duel" ? "Private 1v1" : "Private group"}</h1></header>
            <Invite code={state.code} />

            <section className="roster" aria-labelledby="room-roster-title">
              <div className="room-roster-title"><h2 id="room-roster-title">In the arena</h2><span aria-live="polite">{count} of {capacity(state.mode)} players</span></div>
              <ol>
                {state.members.map(member => (
                  <li key={member.id}>
                    <span className="roster-dot" style={{ background: colors.players[member.id] }} aria-hidden="true">{member.id + 1}</span>
                    <span className="roster-name" dir="auto">{member.name}{member.id === state.playerId && <span className="room-you"> (you)</span>}</span>
                    {member.bot && host ? <button className="button button-quiet" type="button" aria-label={`Remove ${member.name}`} onClick={() => host.removeBot(member.id)}>Remove</button> :
                      <span className="roster-role">{member.bot ? "Bot" : member.id === hostId ? "Host" : member.ready ? "Ready" : "Not ready"}</span>}
                  </li>
                ))}
              </ol>
            </section>

            {host && (
              <div className="room-actions">
                <button className="button button-primary" type="button" disabled={!canStart} aria-describedby={!canStart ? "room-status" : undefined} onClick={() => host.start()}>Start match</button>
                {state.mode === "group" && count < capacity(state.mode) && <button className="button button-secondary" type="button" onClick={() => host.addBot()}>Add bot</button>}
                {!canStart && <p id="room-status" role="status">{count < 2 ? "Invite someone to start." : "Waiting for everyone to get ready."}</p>}
              </div>
            )}

            {guest && (
              <div className="room-actions">
                <button className="button button-primary" type="button" disabled={!local || state.waitingForHost} onClick={() => guest.setReady(!local?.ready)}>{local?.ready && !state.waitingForHost ? "Not ready" : "Ready"}</button>
                <p role="status">{state.waitingForHost ? "Waiting for the host to reopen the lobby." : local?.ready ? "The host can start when everyone is ready." : "Tell the host when you’re ready."}</p>
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}

function Invite({ code }: { code: string }) {
  const [copy, setCopy] = useState<"copied" | "manual" | null>(null);
  const fallback = useRef<HTMLInputElement>(null);
  const link = inviteUrl(window.location.origin, code);

  useEffect(() => {
    if (copy === "manual") { fallback.current?.focus(); fallback.current?.select(); }
  }, [copy]);

  return (
    <div className="invite-block">
      <div className="invite-code"><span>Room code</span><output translate="no">{code}</output></div>
      <button className="button button-secondary" type="button" onClick={async () => {
        try {
          await navigator.clipboard.writeText(link);
          setCopy("copied");
        } catch {
          setCopy("manual");
          fallback.current?.select();
        }
      }}>Copy invite</button>
      {copy === "copied" && <p className="invite-feedback" role="status">Invite copied.</p>}
      {copy === "manual" && <label className="entry-field invite-feedback">Copy this invite link<input ref={fallback} value={link} readOnly translate="no" /></label>}
    </div>
  );
}
