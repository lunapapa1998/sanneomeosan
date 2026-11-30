"use client";

import { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import { input, resetInput } from "./input";
import { clamp } from "./math";
import { useGame } from "./store";

const MOVE_CODES = new Set([
  "KeyW",
  "KeyA",
  "KeyS",
  "KeyD",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "ShiftLeft",
  "ShiftRight",
]);

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable;
}

/**
 * 키보드와 화면 드래그를 공통 입력으로 옮긴다.
 * 글자(e.key)가 아니라 자판 위치(e.code)를 읽기 때문에 한글 입력 상태에서도 WASD가 동작한다.
 */
export function InputBridge() {
  const dom = useThree((s) => s.gl.domElement);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      const game = useGame.getState();
      if (e.code === "Escape") {
        game.dismiss();
        return;
      }
      if (game.phase !== "playing") return;
      if (e.code === "KeyE" || e.code === "Space" || e.code === "Enter") {
        // 버튼에 초점이 있을 때의 Enter/Space는 그 버튼의 몫이다.
        if (e.code !== "KeyE" && e.target instanceof HTMLButtonElement) return;
        // 앉거나 누운 동안에는 E로만 일어난다. 패널의 버튼이 사라진 직후 Enter/Space를 눌러
        // 뜻하지 않게 일어나는 일을 막는다(타이머를 켜 둔 채 공부하는 화면을 지키기 위해).
        if (e.code !== "KeyE" && game.seatedId) return;
        if (!e.repeat) game.interact();
        e.preventDefault();
        return;
      }
      if (MOVE_CODES.has(e.code)) {
        input.keys.add(e.code);
        if (e.code.startsWith("Arrow")) e.preventDefault();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      input.keys.delete(e.code);
    };
    const onBlur = () => resetInput();
    // 16차: 글을 적기 시작하면(돌탑의 소원 등) 누르고 있던 걷기 키를 놓은 것으로 친다. 적는 동안 여행자가 걸어가지 않게.
    const onFocusIn = (e: FocusEvent) => {
      if (isTyping(e.target)) resetInput();
    };
    const onVisibility = () => {
      if (document.hidden) resetInput();
    };

    let active: number | null = null;
    let lastX = 0;
    let lastY = 0;
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === "touch") useGame.getState().setTouch(true);
      if (active !== null) return;
      active = e.pointerId;
      lastX = e.clientX;
      lastY = e.clientY;
      try {
        dom.setPointerCapture(e.pointerId);
      } catch {
        // 일부 브라우저는 이미 끝난 포인터에 대해 예외를 던진다.
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerId !== active) return;
      input.lookDX += e.clientX - lastX;
      input.lookDY += e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerId !== active) return;
      active = null;
      try {
        dom.releasePointerCapture(e.pointerId);
      } catch {
        // 위와 같은 이유.
      }
    };
    const onWheel = (e: WheelEvent) => {
      input.zoom += clamp(e.deltaY, -120, 120) * 0.008;
      e.preventDefault();
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("visibilitychange", onVisibility);
    dom.addEventListener("pointerdown", onPointerDown);
    dom.addEventListener("pointermove", onPointerMove);
    dom.addEventListener("pointerup", onPointerUp);
    dom.addEventListener("pointercancel", onPointerUp);
    dom.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("visibilitychange", onVisibility);
      dom.removeEventListener("pointerdown", onPointerDown);
      dom.removeEventListener("pointermove", onPointerMove);
      dom.removeEventListener("pointerup", onPointerUp);
      dom.removeEventListener("pointercancel", onPointerUp);
      dom.removeEventListener("wheel", onWheel);
      resetInput();
    };
  }, [dom]);

  return null;
}
