"use client";

import { useCallback, useEffect, useId, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { ambience } from "@/game/core/ambience";
import { ORIGINALS } from "@/features/regions/content";
import { BRAND } from "@/lib/brand";

/**
 * 18차 후속 서울로 프롤로그(prompts/18h_followup_integration.md 4). 기획자가 직접 쓴 세 단계 원고를 그대로 보여 준다.
 *
 * ① 블랙아웃(0~2초): 완전한 검은 화면, 서울알림체 헤드라인 두 줄과 작은 설명.
 * ② 시선 전환(2~6초): 어둠이 다 걷히지 않은 채 얇은 고딕 본문과 아카이브 사진이 부드럽게 떠오른다.
 * ③ 참여 연결(6초 이후): 사진 아래쪽 길 위의 핀과 기록 카드가 은은하게 밝혀지고, 안내 카피와 행동 버튼이 살아난다.
 *
 * - 화면 어디를 누르거나 Enter·스페이스를 누르면 다음 단계로 바로 넘어간다(①→②, ②→③). ③에서는 버튼만 반응한다.
 * - 메인 버튼은 기존 이야기(복지콜 서사, escapeScenes)로 잇고, 보조 링크는 창을 닫고 남산둘레길로 간다(EscapeFlow 가 정한다).
 * - 이 어둠은 누군가의 시야를 재현한 것이 아니다. 익숙한 풍경 너머의 이야기를 만나기 위한 연출이다(CLAUDE.md 5).
 * - 사진은 기획자가 직접 찍어 건넨 "골목 너머 남산" 한 장만 쓴다(18차 프롤로그와 같은 사진, 새 그림이나 생성 이미지는 없다).
 *   색과 구도는 손대지 않고, 위에 검은 막을 덮어 어둠이 다 걷히지 않은 느낌만 낸다.
 * - 핀과 기록 카드는 단순한 도형이다. 어떤 로고도 흉내 내지 않는다.
 * - 소리: 소리 설정이 켜져 있을 때만 미세한 숲바람과 발자국(합성음, 현장 녹음이 아니다)을 남긴다(ambience.setHush).
 * - 움직임 감소 설정이면 페이드 없이 바로 보인다(단계의 시간표는 같다).
 */

/** 18차부터 쓰던 기획자의 사진(골목 너머 남산). */
export const PROLOGUE_PHOTO = { src: "/photos/originals/alley-tower.webp", width: 922, height: 1536 };

/** 사진의 설명은 매거진 화보에 이미 적힌 것을 그대로 쓴다(새 문장을 짓지 않는다). */
const PHOTO_ALT = ORIGINALS.flatMap((essay) => essay.photos).find((photo) => photo.src === PROLOGUE_PHOTO.src)?.alt ?? "";

/**
 * 따옴표로 묶인 말(‘배려의 길’)은 줄이 바뀌어도 한 덩어리로 둔다. 글자는 원고 그대로이고, 줄을 나누는 자리만 정한다.
 */
function keepQuoted(line: string): ReactNode {
  const parts = line.split(/(‘[^’]+’)/);
  if (parts.length === 1) return line;
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <span key={i} className="prologue-keep">
        {part}
      </span>
    ) : (
      part
    ),
  );
}

type Step = 1 | 2 | 3;

/** 단계마다 머무는 시간(밀리초). ①은 2초, ②는 4초(지시의 0~2초, 2~6초). ③은 머문다. */
const HOLD: Record<1 | 2, number> = { 1: 2000, 2: 4000 };

export function Prologue({ label, onStart, onBack }: { label: string; onStart: () => void; onBack: () => void }) {
  const P = BRAND.seoulloPrologue;
  const [step, setStep] = useState<Step>(1);
  const mainRef = useRef<HTMLElement>(null);
  const startRef = useRef<HTMLButtonElement>(null);
  // SVG의 url(#…) 안에 들어가므로 영문과 숫자만 남긴다.
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const guideId = `prologue-guide-${uid}`;
  const glowId = `prologue-glow-${uid}`;

  const next = useCallback(() => setStep((s) => (s === 1 ? 2 : 3)), []);

  // 단계의 시간표. 누르면 그 자리에서 다음 단계로 가고, 거기서부터 다시 센다(②는 언제 들어가도 4초 머문다).
  useEffect(() => {
    if (step === 3) return;
    const id = window.setTimeout(next, HOLD[step]);
    return () => window.clearTimeout(id);
  }, [step, next]);

  // 소리: 숲바람과 발자국만 남긴다(소리 설정이 꺼져 있으면 아무 소리도 내지 않는다). 프롤로그가 끝나면 공간의 소리로 돌아간다.
  useEffect(() => {
    ambience.setHush(true);
    return () => ambience.setHush(false);
  }, []);

  // 초점: 처음에는 프롤로그 전체(화면 읽기 프로그램이 이 창 안에서 시작하게), ③에서는 메인 버튼.
  // "다음 장면 바로 보기"에 처음부터 초점을 두면 마우스 없이 연 화면에서 버튼 테두리가 암전 위에 떠 보여, Tab 으로 닿았을 때만 보이게 한다.
  useEffect(() => {
    if (step === 1) mainRef.current?.focus({ preventScroll: true });
    if (step === 3) startRef.current?.focus({ preventScroll: true });
  }, [step]);

  // 키보드: Enter·스페이스·오른쪽 화살표로 다음 단계. 버튼 위에서 누른 것은 버튼이 스스로 처리한다.
  useEffect(() => {
    if (step === 3) return;
    const onKey = (e: KeyboardEvent) => {
      const onButton = e.target instanceof HTMLElement && !!e.target.closest("button, a, input, textarea, select");
      if (onButton) return;
      if (e.code === "Enter" || e.code === "NumpadEnter" || e.code === "Space" || e.code === "ArrowRight") {
        e.preventDefault();
        next();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [step, next]);

  const advance = (e: MouseEvent) => {
    // 버튼의 누름이 화면 전체의 누름으로 한 번 더 번지지 않게 한다(두 단계를 한꺼번에 건너뛰지 않도록).
    e.stopPropagation();
    next();
  };

  return (
    <main ref={mainRef} tabIndex={-1} className={`prologue is-step-${step}`} aria-label={label} onClick={step < 3 ? next : undefined}>
      <div className="prologue-stage" aria-live="polite">
        {/* ① 블랙아웃: ②로 넘어가면 천천히 사라지고, ③에서는 그리지 않는다. */}
        {step < 3 && (
          <section className={`prologue-dark${step > 1 ? " is-gone" : ""}`} aria-hidden={step > 1}>
            <h1 className="prologue-headline">
              {/* 두 줄은 따로 세우되, 화면 읽기 프로그램이 붙여 읽지 않도록 사이에 띄어쓰기를 둔다. */}
              {P.headline.map((line, i) => (
                <span key={line}>
                  {i > 0 && " "}
                  {line}
                </span>
              ))}
            </h1>
            <p className="prologue-note">{P.note}</p>
          </section>
        )}

        {/* ②·③ 시선 전환과 참여 연결. ③의 자리는 처음부터 비워 두어, 나타날 때 글이 밀려 움직이지 않게 한다. */}
        {step > 1 && (
          <div className="prologue-editorial">
            <div className="prologue-spread">
              <figure className="prologue-archive">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={PROLOGUE_PHOTO.src} alt={PHOTO_ALT} width={PROLOGUE_PHOTO.width} height={PROLOGUE_PHOTO.height} decoding="async" />
                <span className="prologue-veil" aria-hidden="true" />
                <svg className="prologue-trail" viewBox="0 0 240 120" preserveAspectRatio="xMidYMax meet" aria-hidden="true" focusable="false">
                  <defs>
                    <filter id={glowId} x="-60%" y="-60%" width="220%" height="220%">
                      <feGaussianBlur stdDeviation="3.2" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                  </defs>
                  {/* 길: 아래 왼쪽에서 위 오른쪽으로 이어지는 점선. */}
                  <path className="trail-path" d="M-6 114 C 34 104 58 86 98 82 S 168 64 200 44 S 236 22 248 18" />
                  {/* 기록 카드 두 장: 둥근 종이에 글줄 두 개. */}
                  <g className="trail-card" style={{ ["--d" as string]: "0.55s" }} transform="translate(58 50)">
                    <rect width="46" height="27" rx="4" />
                    <line x1="7" y1="10" x2="34" y2="10" />
                    <line x1="7" y1="18" x2="26" y2="18" />
                  </g>
                  <g className="trail-card" style={{ ["--d" as string]: "1.15s" }} transform="translate(150 70)">
                    <rect width="46" height="27" rx="4" />
                    <line x1="7" y1="10" x2="34" y2="10" />
                    <line x1="7" y1="18" x2="26" y2="18" />
                  </g>
                  {/* 길 위의 핀 세 개. 차례로 은은하게 밝혀진다. */}
                  {(
                    [
                      [44, 103, "0.2s"],
                      [124, 77, "0.8s"],
                      [204, 41, "1.4s"],
                    ] as const
                  ).map(([x, y, d]) => (
                    <g key={x} className="trail-pin" style={{ ["--d" as string]: d }} transform={`translate(${x} ${y})`} filter={`url(#${glowId})`}>
                      <ellipse className="trail-pin-glow" cx="0" cy="1" rx="8" ry="2.6" />
                      <path d="M0 0 C -1.8 -3.6 -5.6 -6.2 -5.6 -10.2 A 5.6 5.6 0 1 1 5.6 -10.2 C 5.6 -6.2 1.8 -3.6 0 0 Z" />
                      <circle className="trail-pin-dot" cx="0" cy="-10.2" r="2" />
                    </g>
                  ))}
                </svg>
              </figure>

              <div className="prologue-copy">
                <div className="prologue-body">
                  {P.body.map((line, i) => (
                    <p key={line} style={{ animationDelay: `${0.35 + i * 0.22}s` }}>
                      {keepQuoted(line)}
                    </p>
                  ))}
                </div>

                <div className={`prologue-join${step === 3 ? " is-on" : ""}`} aria-hidden={step < 3}>
                  <div className="prologue-guide" id={guideId}>
                    {P.guide.map((line) => (
                      <p key={line}>{line}</p>
                    ))}
                  </div>
                  <div className="prologue-actions">
                    <button ref={startRef} type="button" className="story-next" aria-describedby={guideId} tabIndex={step === 3 ? 0 : -1} onClick={onStart}>
                      {P.start}
                    </button>
                    <button type="button" className="story-link" tabIndex={step === 3 ? 0 : -1} onClick={onBack}>
                      {P.back}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 화면을 누르는 대신 키보드나 화면 읽기 프로그램으로 넘길 때 쓰는 버튼. 초점이 왔을 때만 화면 아래에 보인다. */}
      {step < 3 && (
        <button type="button" className="prologue-advance" onClick={advance}>
          다음 장면 바로 보기
        </button>
      )}
    </main>
  );
}
