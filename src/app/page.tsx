"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { colors } from "../game/court-art";
import { botCounts, botNames, type BotCount } from "../game/match";

const PracticeMatch = dynamic(() => import("../components/ArenaMatch").then(module => module.PracticeMatch), {
  ssr: false,
  loading: () => <main id="main" className="opening-arena" role="status">Opening arena…</main>,
});

type Scene = "home" | "practice" | "match";

export default function Home() {
  const [scene, setScene] = useState<Scene>("home");
  const [name, setName] = useState("");
  const [botCount, setBotCount] = useState<BotCount>(3);
  const [matchNumber, setMatchNumber] = useState(0);
  const title = useRef<HTMLHeadingElement>(null);
  const hasNavigated = useRef(false);
  const playerName = name.trim() || "Player";

  useEffect(() => {
    if (hasNavigated.current && scene !== "match") title.current?.focus();
  }, [scene]);

  function goTo(next: Scene) {
    hasNavigated.current = true;
    setScene(next);
  }

  function playBots(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    goTo("practice");
  }

  if (scene === "match") {
    return <PracticeMatch key={matchNumber} name={playerName} botCount={botCount} onLeave={() => goTo("practice")} onRematch={() => setMatchNumber(number => number + 1)} />;
  }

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

          <form className="entry-form" onSubmit={playBots}>
            <div className="entry-field">
              <label htmlFor="player-name">Name <span>optional</span></label>
              <input id="player-name" name="nickname" autoComplete="nickname" maxLength={20} spellCheck={false} placeholder="Pick a name…" value={name} onChange={event => setName(event.target.value)} />
            </div>
            <button className="button button-primary" type="submit">Play bots</button>
          </form>

          <details className="controls-help">
            <summary>Controls</summary>
            <p><strong>Touch</strong> Use the left stick to move and the right stick to aim.</p>
            <p><strong>Keyboard</strong> Move with WASD. Aim with the mouse or arrow keys.</p>
          </details>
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

          <section className="roster" aria-labelledby="roster-title">
            <h2 id="roster-title">In the arena</h2>
            <ol>
              {[playerName, ...botNames.slice(0, botCount)].map((fighter, index) => (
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
