"use client";

import { useEffect, useRef, useState } from "react";
import { BRAND } from "@/lib/brand";

/**
 * 18차 서울로 프롤로그의 앞부분: 완전한 어둠 → 남산 사진 한 장 위의 작은 원형 시야 → 여행자의 독백 두 줄 → 다시 완전한 어둠.
 * (prompts/18_seoullo_entry_and_design.md 3-1~3-3, 3-6)
 *
 * - 이 장면은 누군가의 실제 시야를 재현한 것이 아니다. 평소 발견하지 못했던 길과 도시의 보행 장벽을 상징하는 연출이다(지시 3-7, CLAUDE.md 5).
 * - 사진은 기획자가 직접 찍어 건넨 남산 사진 한 장만 쓴다(색과 구도 그대로). 지역마다 다른 사진은 3차 프로젝트의 몫이다.
 * - 사진 위에 검은 막을 덮고 작은 원만 뚫어 보여 준다(가벼운 방식, 지시 3-2). 원의 자리는 매 프레임 CSS 변수로만 바꾼다(React 상태에 넣지 않는다).
 * - 빠른 깜빡임, 갑작스러운 확대, 흔들림, 여러 사진의 전환은 쓰지 않는다. 원은 작은 점에서 1.6초에 걸쳐 작은 창으로 열린다.
 * - 약 12초(지시 3-6의 8~15초). 언제든 건너뛸 수 있다. 움직임 감소 설정이면 원이 움직이지 않는다.
 */

/** 제한된 시야 장면의 남산 사진 한 장(기획자가 직접 찍은 "골목 너머 남산"). */
export const PROLOGUE_PHOTO = { src: "/photos/originals/alley-tower.webp", width: 922, height: 1536 };

/** 화면 읽기 프로그램에 들려줄 장면 설명. 어둠이 무엇을 뜻하는지도 함께 알린다. */
const VISION_DESCRIPTION =
  "검은 화면에 작은 원 하나만큼 남산 풍경이 비칩니다. 원은 천천히 움직이며 풍경의 아주 작은 부분만 보여 줍니다. 이 어둠은 누군가의 시야를 재현한 것이 아닙니다. 걸음을 가로막는 도시의 장벽을 뜻합니다.";

/** 장면의 시간표(밀리초). */
const AT = { vision: 900, line1: 2600, line2: 6400, out: 10400, done: 11900 } as const;

type Phase = "dark" | "vision" | "line1" | "line2" | "out";

function reducedMotion(): boolean {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

export function Prologue({ onDone }: { onDone: () => void }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const skipRef = useRef<HTMLButtonElement>(null);
  const doneRef = useRef(onDone);
  const [phase, setPhase] = useState<Phase>("dark");

  useEffect(() => {
    doneRef.current = onDone;
  }, [onDone]);

  useEffect(() => {
    const still = reducedMotion();
    // 키보드와 화면 읽기 프로그램을 쓰는 여행자가 장면에 바로 닿도록, 건너뛰기에 먼저 초점을 둔다.
    skipRef.current?.focus({ preventScroll: true });
    const timers = [
      window.setTimeout(() => setPhase("vision"), AT.vision),
      window.setTimeout(() => setPhase("line1"), AT.line1),
      window.setTimeout(() => setPhase("line2"), AT.line2),
      window.setTimeout(() => setPhase("out"), AT.out),
      window.setTimeout(() => doneRef.current(), AT.done),
    ];
    const el = stageRef.current;
    let raf = 0;
    // 세로 화면(휴대전화)에서는 사진이 세로 전체로 보이므로 타워가 화면의 조금 아래에 온다. 원이 지나는 높이를 그에 맞춘다.
    const portrait = window.innerHeight > window.innerWidth;
    const midY = portrait ? 46 : 38;
    if (el && still) {
      // 움직임 감소: 원은 한자리(타워 쪽)에 머물고, 처음부터 작은 창의 크기다.
      el.style.setProperty("--vx", "50%");
      el.style.setProperty("--vy", `${midY}%`);
      el.style.setProperty("--vr", "1");
    } else if (el) {
      const start = performance.now();
      const tick = (now: number) => {
        const t = (now - start) / 1000;
        // 느린 길: 오른쪽의 나뭇가지에서 열려, 첫 독백 무렵 타워를 지나, 왼쪽의 전봇대와 전깃줄 쪽으로 흘러간다.
        // 화면 위쪽 2/3 안에서만 떠돌아 아래의 독백 글자와 겹치지 않는다.
        const x = 50 + 26 * Math.sin(0.64 - t * 0.2) + 3 * Math.sin(t * 0.47 + 2);
        const y = midY + 9 * Math.sin(t * 0.27 + 1.2) + 3 * Math.sin(t * 0.61);
        // 작은 점에서 작은 창으로 천천히 열린다(부드러운 계단 함수).
        const k = Math.min(1, Math.max(0, (now - start - AT.vision) / 1600));
        const open = 0.14 + 0.86 * k * k * (3 - 2 * k);
        el.style.setProperty("--vx", `${x.toFixed(2)}%`);
        el.style.setProperty("--vy", `${y.toFixed(2)}%`);
        el.style.setProperty("--vr", open.toFixed(3));
        raf = window.requestAnimationFrame(tick);
      };
      raf = window.requestAnimationFrame(tick);
    }
    return () => {
      timers.forEach((id) => window.clearTimeout(id));
      window.cancelAnimationFrame(raf);
    };
  }, []);

  const showVision = phase !== "dark" && phase !== "out";
  const showLine1 = phase === "line1" || phase === "line2";
  const showLine2 = phase === "line2";

  return (
    <main className={`prologue is-${phase}`} aria-label={BRAND.escape}>
      <div ref={stageRef} className={`prologue-vision${showVision ? " is-on" : ""}`} aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={PROLOGUE_PHOTO.src} alt="" width={PROLOGUE_PHOTO.width} height={PROLOGUE_PHOTO.height} decoding="async" />
        <span className="prologue-mask" />
      </div>
      <p className="visually-hidden">{VISION_DESCRIPTION}</p>
      {/* 문장은 차례가 되었을 때만 그려, 화면 읽기 프로그램도 한 줄씩 읽게 한다. */}
      <div className={`prologue-words${phase === "out" ? " is-leaving" : ""}`} aria-live="polite">
        {(showLine1 || phase === "out") && <p className="prologue-line">{BRAND.prologueLines[0]}</p>}
        {(showLine2 || phase === "out") && <p className="prologue-line">{BRAND.prologueLines[1]}</p>}
      </div>
      <button ref={skipRef} type="button" className="prologue-skip" onClick={() => doneRef.current()}>
        건너뛰기
      </button>
    </main>
  );
}
