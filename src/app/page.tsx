"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { colors } from "../game/court-art";
import { botCounts, botNames, type BotCount } from "../game/match";
import { limitPlayerName, maxNameLength, playerName } from "../game/players";
import type { RoomMode } from "../multiplayer/lobby";
import { readRoomCode } from "../multiplayer/room-code";
import type { RoomRequest } from "../multiplayer/room-state";

const PracticeMatch = dynamic(() => import("../components/ArenaMatch").then(module => module.PracticeMatch), {
  ssr: false,
  loading: () => <main id="main" className="opening-arena" role="status">Opening arena…</main>,
});
const OnlineRoom = dynamic(() => import("../components/OnlineRoom").then(module => module.OnlineRoom), {
  ssr: false,
  loading: () => <main className="opening-arena" role="status">Opening room…</main>,
});

type Scene = "home" | "practice" | "match" | "create" | "join" | "online";

export default function Home() {
  const [scene, setScene] = useState<Scene>("home");
  const [name, setName] = useState("");
  const [botCount, setBotCount] = useState<BotCount>(3);
  const [matchNumber, setMatchNumber] = useState(0);
  const [mode, setMode] = useState<RoomMode>("duel");
  const [allowSpectators, setAllowSpectators] = useState(false);
  const [hideRoomPositions, setHideRoomPositions] = useState(false);
  const [hidePracticePositions, setHidePracticePositions] = useState(false);
  const [code, setCode] = useState("");
  const [codeError, setCodeError] = useState(false);
  const [roomRequest, setRoomRequest] = useState<RoomRequest | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const codeInput = useRef<HTMLInputElement>(null);
  const hasNavigated = useRef(false);
  const displayName = playerName(name);

  useEffect(() => {
    try { setName(limitPlayerName(sessionStorage.getItem("unalive-name") ?? "")); } catch { /* Storage can be unavailable in private contexts. */ }
    const invite = new URLSearchParams(window.location.search).get("room");
    if (invite === null) return;
    const parsed = readRoomCode(invite);
    setCode(parsed ?? "");
    setCodeError(parsed === null);
    hasNavigated.current = true;
    setScene("join");
  }, []);

  function changeName(value: string) {
    const bounded = limitPlayerName(value);
    setName(bounded);
    try { sessionStorage.setItem("unalive-name", bounded); } catch { /* The name is still available for this page. */ }
  }

  useEffect(() => {
    if (hasNavigated.current && scene !== "match" && scene !== "online") title.current?.focus();
  }, [scene]);

  function goTo(next: Scene) {
    hasNavigated.current = true;
    if (next === "home") {
      const current = new URL(window.location.href);
      if (current.searchParams.has("room")) {
        current.searchParams.delete("room");
        window.history.replaceState(null, "", current);
      }
      setCodeError(false);
    }
    setScene(next);
  }

  function openRoom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (scene === "create") {
      setRoomRequest({ role: "host", name: displayName, mode, allowSpectators, hidePositions: hideRoomPositions });
    } else {
      const parsed = readRoomCode(code);
      if (!parsed) {
        setCodeError(true);
        codeInput.current?.focus();
        return;
      }
      const url = new URL(window.location.href);
      url.searchParams.set("room", parsed);
      window.history.replaceState(null, "", url);
      setRoomRequest({ role: "guest", name: displayName, code: parsed });
    }
    goTo("online");
  }

  if (scene === "match") {
    return <PracticeMatch key={matchNumber} name={displayName} botCount={botCount} hidePositions={hidePracticePositions}
      onLeave={() => goTo("practice")} onRematch={() => setMatchNumber(number => number + 1)} />;
  }
  if (scene === "online" && roomRequest) return <OnlineRoom request={roomRequest} onBack={() => goTo(roomRequest.role === "host" ? "create" : "join")} />;

  const nameField = (
    <div className="entry-field">
      <label htmlFor="player-name">Name <span>optional</span></label>
      <input id="player-name" name="nickname" autoComplete="nickname" maxLength={maxNameLength * 2} spellCheck={false} placeholder="Pick a name…" value={name} onChange={event => changeName(event.target.value)} />
    </div>
  );

  return (
    <main id="main" className="menu-screen" aria-labelledby="screen-title">
      {scene === "home" ? (
        <div className="menu-column home">
          <header className="home-header">
            <h1 className="wordmark" id="screen-title" ref={title} tabIndex={-1} translate="no">unalive.io</h1>
            <p>Move. Aim. Everyone fires at zero.</p>
          </header>

          <div className="cover-court" aria-hidden="true">
            <div className="cover-field">
              <span className="cover-corner corner-nw" /><span className="cover-corner corner-ne" />
              <span className="cover-corner corner-sw" /><span className="cover-corner corner-se" />
              <span className="cover-dot cover-local" /><span className="cover-dot cover-bot" />
              <span className="cover-dot cover-second" /><span className="cover-aim" />
            </div>
          </div>

          <form className="entry-form" onSubmit={event => { event.preventDefault(); goTo("create"); }}>
            {nameField}
            <button className="button button-primary" type="submit">Create room</button>
            <div className="home-actions">
              <button className="button button-secondary" type="button" onClick={() => goTo("join")}>Join room</button>
              <button className="button button-secondary" type="button" onClick={() => goTo("practice")}>Play bots</button>
            </div>
          </form>

          <details className="controls-help">
            <summary>Controls</summary>
            <p><strong>Touch</strong> Use the left stick to move and the right stick to aim.</p>
            <p><strong>Keyboard</strong> Move with WASD. Aim with the mouse or arrow keys.</p>
          </details>
        </div>
      ) : scene === "create" || scene === "join" ? (
        <div className="menu-column room-menu">
          <div className="practice-nav"><button className="button button-quiet" type="button" onClick={() => goTo("home")}>Back</button><span translate="no">unalive.io</span></div>
          <header><h1 id="screen-title" ref={title} tabIndex={-1}>{scene === "create" ? "Create room" : "Join room"}</h1></header>
          <form className="entry-form room-form" onSubmit={openRoom}>
            {nameField}
            {scene === "create" ? (
              <fieldset className="bot-picker">
                <legend>Room type</legend>
                <div className="room-modes">
                  <label><input type="radio" name="room-mode" checked={mode === "duel"} onChange={() => setMode("duel")} /><span><strong>1v1</strong><small>Two players</small></span></label>
                  <label><input type="radio" name="room-mode" checked={mode === "group"} onChange={() => setMode("group")} /><span><strong>Group</strong><small>Up to eight</small></span></label>
                </div>
              </fieldset>
            ) : (
              <div className="entry-field">
                <label htmlFor="room-code">Room code or invite link</label>
                <input id="room-code" ref={codeInput} name="room-code" value={code} onChange={event => { setCode(event.target.value); setCodeError(false); }}
                  autoComplete="off" spellCheck={false} autoCapitalize="characters" maxLength={512} placeholder="ABCD2345…" translate="no"
                  aria-invalid={codeError || undefined} aria-describedby={codeError ? "code-error" : undefined} />
                {codeError && <p id="code-error" role="alert" className="room-error">Enter the eight-character room code or paste an invite link.</p>}
              </div>
            )}
            {scene === "create" && (
              <div>
                <PositionOption checked={hideRoomPositions} onChange={setHideRoomPositions} />
                {mode === "group" && (
                  <label className="room-option">
                    <input type="checkbox" checked={allowSpectators} onChange={event => setAllowSpectators(event.target.checked)} />
                    <span>Allow spectators during a match</span>
                  </label>
                )}
              </div>
            )}
            <button className="button button-primary" type="submit">{scene === "create" ? "Create room" : "Join room"}</button>
          </form>
        </div>
      ) : (
        <div className="menu-column practice">
          <div className="practice-nav"><button className="button button-quiet" type="button" onClick={() => goTo("home")}>Back</button><span translate="no">unalive.io</span></div>
          <header><h1 id="screen-title" ref={title} tabIndex={-1}>Practice</h1><p>Pick how many bots you want in the arena.</p></header>

          <fieldset className="bot-picker">
            <legend>Opponents</legend>
            <div className="bot-options">
              {botCounts.map(count => (
                <label key={count}>
                  <input type="radio" name="bot-count" value={count} checked={botCount === count} onChange={() => setBotCount(count)} />
                  {count} {count === 1 ? "bot" : "bots"}
                </label>
              ))}
            </div>
          </fieldset>

          <PositionOption checked={hidePracticePositions} onChange={setHidePracticePositions} />

          <section className="roster" aria-labelledby="roster-title">
            <h2 id="roster-title">In the arena</h2>
            <ol>
              {[displayName, ...botNames.slice(0, botCount)].map((fighter, index) => (
                <li key={index}>
                  <span className="roster-dot" style={{ background: colors.players[index] }} aria-hidden="true">{index + 1}</span>
                  <span className="roster-name" dir="auto">{fighter}</span>
                  <span className="roster-role">{index === 0 ? "You" : "Bot"}</span>
                </li>
              ))}
            </ol>
          </section>

          <button className="button button-primary" type="button" onClick={() => goTo("match")}>Start match</button>
        </div>
      )}
    </main>
  );
}

function PositionOption({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="room-option">
      <input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)} />
      <span>Hide opponent positions until the volley</span>
    </label>
  );
}
