"use client";

import { useEffect, useRef } from "react";
import { input } from "@/game/core/input";

const RADIUS = 46;
const DEADZONE = 0.14;

/** 화면 왼쪽 아래의 가상 조이스틱. 터치 기기에서 걷는 방법. */
export function Joystick() {
  const base = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = base.current;
    if (!el) return;
    let active: number | null = null;
    let cx = 0;
    let cy = 0;

    const apply = (dx: number, dy: number) => {
      const len = Math.hypot(dx, dy);
      const limited = Math.min(len, RADIUS);
      const ux = len > 0 ? dx / len : 0;
      const uy = len > 0 ? dy / len : 0;
      if (knob.current) knob.current.style.transform = `translate(${ux * limited}px, ${uy * limited}px)`;
      const amount = limited / RADIUS;
      if (amount < DEADZONE) {
        input.joyX = 0;
        input.joyY = 0;
      } else {
        const scaled = (amount - DEADZONE) / (1 - DEADZONE);
        input.joyX = ux * scaled;
        input.joyY = -uy * scaled;
      }
    };
    const release = () => {
      active = null;
      input.joyX = 0;
      input.joyY = 0;
      if (knob.current) knob.current.style.transform = "translate(0px, 0px)";
      el.classList.remove("is-held");
    };

    const onDown = (e: PointerEvent) => {
      if (active !== null) return;
      active = e.pointerId;
      const rect = el.getBoundingClientRect();
      cx = rect.left + rect.width / 2;
      cy = rect.top + rect.height / 2;
      el.setPointerCapture(e.pointerId);
      el.classList.add("is-held");
      apply(e.clientX - cx, e.clientY - cy);
      e.preventDefault();
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerId !== active) return;
      apply(e.clientX - cx, e.clientY - cy);
    };
    const onUp = (e: PointerEvent) => {
      if (e.pointerId === active) release();
    };

    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    el.addEventListener("lostpointercapture", onUp);
    return () => {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      el.removeEventListener("lostpointercapture", onUp);
      release();
    };
  }, []);

  return (
    <div ref={base} className="joystick" aria-hidden="true">
      <div ref={knob} className="joystick-knob" />
    </div>
  );
}
