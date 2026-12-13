"use client";

import { useCallback, useEffect, useRef, type PointerEvent } from "react";
import { limitVector, zero, type Vector } from "../game/arena";

type Props = { label: "Move" | "Aim"; active: boolean; onInput: (direction: Vector) => void };

export function Joystick({ label, active, onInput }: Props) {
  const base = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLSpanElement>(null);
  const activePointer = useRef<number | null>(null);
  const bounds = useRef({ x: 0, y: 0, travel: 1 });

  const reset = useCallback(() => {
    const pointer = activePointer.current;
    activePointer.current = null;
    if (pointer !== null && base.current?.hasPointerCapture(pointer)) base.current.releasePointerCapture(pointer);
    if (knob.current) knob.current.style.transform = "";
    onInput(zero);
  }, [onInput]);

  useEffect(() => {
    if (!active) {
      reset();
      knob.current?.style.removeProperty("--stick-direction-visible");
    }
    window.addEventListener("blur", reset);
    const onVisibility = () => { if (document.hidden) reset(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("blur", reset);
      document.removeEventListener("visibilitychange", onVisibility);
      reset();
    };
  }, [active, reset]);

  function track(event: PointerEvent<HTMLDivElement>) {
    if (activePointer.current !== event.pointerId) return;
    const { x, y, travel } = bounds.current;
    const direction = limitVector({ x: (event.clientX - x) / travel, y: (event.clientY - y) / travel });
    if (knob.current) {
      knob.current.style.transform = `translate(${direction.x * travel}px, ${direction.y * travel}px)`;
      if (label === "Aim" && Math.hypot(direction.x, direction.y) >= 0.15) {
        knob.current.style.setProperty("--stick-angle", `${Math.atan2(direction.y, direction.x) + Math.PI / 2}rad`);
        knob.current.style.setProperty("--stick-direction-visible", "1");
      }
    }
    onInput(direction);
  }

  return (
    <div className="stick">
      <div
        ref={base}
        className="stick-zone"
        aria-hidden="true"
        onPointerDown={event => {
          if (!active || activePointer.current !== null || event.button !== 0) return;
          const rect = event.currentTarget.getBoundingClientRect();
          bounds.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2, travel: rect.width * 0.25 };
          activePointer.current = event.pointerId;
          event.currentTarget.setPointerCapture(event.pointerId);
          track(event);
        }}
        onPointerMove={track}
        onPointerUp={event => { if (activePointer.current === event.pointerId) reset(); }}
        onPointerCancel={event => { if (activePointer.current === event.pointerId) reset(); }}
        onLostPointerCapture={event => { if (activePointer.current === event.pointerId) reset(); }}
      >
        <span className="stick-track"><span ref={knob} className={`stick-knob${label === "Aim" ? " stick-knob-aim" : ""}`} /></span>
      </div>
      <span className="stick-label">{label}</span>
    </div>
  );
}
