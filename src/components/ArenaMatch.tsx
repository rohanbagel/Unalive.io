"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { angleBetween, court, zero, type Vector } from "../game/arena";
import { drawCourt } from "../game/court-art";
import type { BotCount } from "../game/match";
import { practiceSession, type MatchSession, type MatchView } from "../game/match-view";
import { Joystick } from "./Joystick";

type Props = { session: MatchSession; onLeave: () => void; onRematch: () => void };

const movementKeys = ["KeyW", "KeyA", "KeyS", "KeyD"];
const aimKeys = ["ArrowUp", "ArrowLeft", "ArrowDown", "ArrowRight"];

function axes(held: Set<string>, [up, left, down, right]: string[]): Vector {
  return { x: Number(held.has(right)) - Number(held.has(left)), y: Number(held.has(down)) - Number(held.has(up)) };
}

function readHud(match: MatchView, playerId: number) {
  return {
    phase: match.phase,
    round: match.round,
    count: Math.max(1, Math.ceil(match.remaining)),
    alive: match.fighters.filter(fighter => fighter.alive).length,
    localAlive: match.fighters.some(fighter => fighter.id === playerId && fighter.alive),
  };
}

export function PracticeMatch({ name, botCount, ...actions }: Omit<Props, "session"> & { name: string; botCount: BotCount }) {
  const [session] = useState(() => practiceSession(name, botCount));
  return <ArenaMatch session={session} {...actions} />;
}

export function ArenaMatch({ session, onLeave, onRematch }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const pressed = useRef(new Set<string>());
  const touchMove = useRef(zero);
  const aim = useRef<number | null>(null);
  const cursor = useRef<Vector | null>(null);
  const paused = useRef(false);
  const [hud, setHud] = useState(() => readHud(session.view(), session.playerId));
  const [watching, setWatching] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);

  const setTouchMove = useCallback((direction: Vector) => { touchMove.current = direction; }, []);
  const setTouchAim = useCallback((direction: Vector) => {
    if (Math.hypot(direction.x, direction.y) < 0.15) return;
    cursor.current = null;
    aim.current = Math.atan2(direction.y, direction.x);
  }, []);

  useEffect(() => {
    heading.current?.focus();
  }, []);

  useEffect(() => {
    if (hud.phase === "finished") resultHeading.current?.focus();
  }, [hud.phase]);

  useEffect(() => {
    const surface = canvas.current;
    const context = surface?.getContext("2d");
    if (!surface || !context) return;

    let previousTime: number | null = null;
    let frame = 0;
    let displayed = readHud(session.view(), session.playerId);

    function paint() {
      if (!surface || !context) return;
      context.setTransform(surface.width / court.width, 0, 0, surface.height / court.height, 0, 0);
      drawCourt(context, session.view(), session.playerId, session.aim());
    }

    function resize() {
      if (!surface) return;
      const scale = Math.min(window.devicePixelRatio || 1, 2);
      surface.width = Math.max(1, Math.round(surface.clientWidth * scale));
      surface.height = Math.max(1, Math.round(surface.clientHeight * scale));
      paint();
    }

    function clearInput() {
      pressed.current.clear();
      touchMove.current = zero;
      cursor.current = null;
    }

    function onKeyDown(event: KeyboardEvent) {
      if (paused.current || displayed.phase !== "aiming" || !displayed.localAlive || event.altKey || event.metaKey || event.ctrlKey) return;
      if (!movementKeys.includes(event.code) && !aimKeys.includes(event.code)) return;
      event.preventDefault();
      pressed.current.add(event.code);
      if (aimKeys.includes(event.code)) cursor.current = null;
    }

    function onKeyUp(event: KeyboardEvent) {
      pressed.current.delete(event.code);
    }

    function onVisibility() {
      if (document.hidden) clearInput();
      previousTime = null;
    }

    function tick(now: number) {
      const elapsed = previousTime === null ? 0 : Math.min((now - previousTime) / 1000, 0.05);
      previousTime = now;
      const before = displayed.phase;

      if (!document.hidden && (!paused.current || session.online)) {
        const movement = axes(pressed.current, movementKeys);
        const keyboardAim = axes(pressed.current, aimKeys);
        if (keyboardAim.x || keyboardAim.y) aim.current = Math.atan2(keyboardAim.y, keyboardAim.x);
        if (cursor.current) {
          const position = session.view().fighters.find(fighter => fighter.id === session.playerId)?.position;
          if (position && Math.hypot(cursor.current.x - position.x, cursor.current.y - position.y) > 3) {
            aim.current = angleBetween(position, cursor.current);
          }
        }

        session.step({ move: movement.x || movement.y ? movement : touchMove.current, aim: aim.current }, elapsed, now);
        const current = readHud(session.view(), session.playerId);
        if (before === "aiming" && current.phase !== "aiming") {
          clearInput();
          aim.current = null;
        }
        if (current.phase !== displayed.phase || current.round !== displayed.round || current.count !== displayed.count || current.alive !== displayed.alive || current.localAlive !== displayed.localAlive) {
          displayed = current;
          setHud(current);
        }
        paint();
      }

      if (displayed.phase !== "finished") frame = requestAnimationFrame(tick);
    }

    const observer = new ResizeObserver(resize);
    observer.observe(surface);
    resize();
    frame = requestAnimationFrame(tick);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", clearInput);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", clearInput);
      document.removeEventListener("visibilitychange", onVisibility);
      clearInput();
    };
  }, [session]);

  function aimAtPointer(event: PointerEvent<HTMLCanvasElement>) {
    if (event.pointerType !== "mouse" || hud.phase !== "aiming" || !hud.localAlive) return;
    const rect = event.currentTarget.getBoundingClientRect();
    cursor.current = { x: (event.clientX - rect.x) / rect.width * court.width, y: (event.clientY - rect.y) / rect.height * court.height };
  }

  const match = session.view();
  const final = hud.phase === "finished" ? match.volley?.outcome : null;
  const winner = final?.kind === "win" ? match.fighters.find(fighter => fighter.id === final.winnerId) : null;
  const resultTitle = winner?.id === session.playerId ? "You won" : winner ? `${winner.name} won` : "Draw";
  const showSpectating = !hud.localAlive && hud.phase !== "reveal" && (!match.volley || match.volley.outcome.kind === "continue");
  const status = hud.phase === "aiming" ? "Aim now" : hud.phase === "locked" ? "Locked" : hud.phase === "reveal" ? "Volley" : "Round over";
  const canPlay = hud.localAlive && hud.phase === "aiming" && !confirmLeave;
  const courtLabel = hud.phase === "reveal" ? "Arena. All firing lines are visible." : "Arena with visible player positions";

  return (
    <main id="main" className="match-screen" aria-labelledby="match-title">
      <header className="match-hud">
        <div className="match-meta">
          <h1 id="match-title" ref={heading} tabIndex={-1}>Round {hud.round}</h1>
          <span>{hud.alive} left</span>
        </div>
        <div className="match-clock" data-last={hud.phase === "aiming" && hud.count === 1} aria-live="off">
          {hud.phase === "aiming" ? <span aria-label={`${hud.count} seconds left`}>{hud.count}</span> : status}
        </div>
        <button className="button button-quiet leave-button" type="button" onClick={() => {
          paused.current = true;
          pressed.current.clear();
          touchMove.current = zero;
          cursor.current = null;
          setConfirmLeave(true);
        }}>Leave</button>
      </header>

      <div className="court-slot">
        <div className="court-frame">
          <canvas
            ref={canvas} role="img" aria-label={courtLabel}
            onPointerMove={aimAtPointer} onPointerDown={aimAtPointer} onPointerLeave={() => { cursor.current = null; }}
          >
            This game needs Canvas 2D to draw the arena.
          </canvas>
        </div>
      </div>

      <p className="sr-only" role="status">{final ? "" : `Round ${hud.round}. ${status}. ${hud.alive} left.`}</p>

      {final ? (
        <section className="result-tray" aria-labelledby="result-title">
          <div>
            <h2 id="result-title" ref={resultHeading} tabIndex={-1}>{resultTitle}</h2>
            {final.kind === "draw" && <p>Nobody made it.</p>}
          </div>
          <button className="button button-primary" type="button" onClick={onRematch}>{session.online ? "Back to lobby" : "Play again"}</button>
        </section>
      ) : showSpectating || watching ? (
        <section className="result-tray" aria-label="Spectating">
          <div><h2>{watching ? "Watching" : "You’re out"}</h2><p>{hud.alive} left in the arena.</p></div>
          {!watching && <button className="button button-primary" type="button" onClick={() => setWatching(true)}>Keep watching</button>}
        </section>
      ) : (
        <div className="controls-tray">
          <p className="desktop-controls">Move with WASD. Aim with the mouse or arrow keys.</p>
          <div className="touch-controls" aria-label="Touch controls">
            <Joystick label="Move" active={canPlay} onInput={setTouchMove} />
            <Joystick label="Aim" active={canPlay} onInput={setTouchAim} />
          </div>
        </div>
      )}

      {confirmLeave && <LeaveMatch online={session.online} onCancel={() => { paused.current = false; setConfirmLeave(false); }} onLeave={onLeave} />}
    </main>
  );
}

function LeaveMatch({ online, onCancel, onLeave }: { online: boolean; onCancel: () => void; onLeave: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  return (
    <dialog ref={dialog} className="leave-dialog" aria-labelledby="leave-title" onClose={onCancel}>
      <h2 id="leave-title">{online ? "Leave room?" : "Leave practice?"}</h2>
      <p>{online ? "You’ll leave this room and the current match." : "This ends the current match."}</p>
      <form method="dialog" className="dialog-actions">
        <button className="button button-secondary" value="cancel">Stay</button>
        <button className="button button-primary" type="button" onClick={onLeave}>Leave match</button>
      </form>
    </dialog>
  );
}
