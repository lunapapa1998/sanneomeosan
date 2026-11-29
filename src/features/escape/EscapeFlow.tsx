"use client";

import { useState } from "react";
import { useGame } from "@/game/core/store";
import { BRAND, walkInfo } from "@/lib/brand";
import { useJournal, type Companion } from "@/lib/journal";
import { TUTORIAL_NOTICE, TUTORIAL_SPOTS } from "./tutorial";

type Stage = "story" | "story-text" | "companion" | "ready" | "text";

const COLORS = [
  { name: "먹빛", hex: "#24382E" },
  { name: "솔빛", hex: "#3F6B4F" },
  { name: "단풍빛", hex: "#C8553D" },
  { name: "볕빛", hex: "#F4D58D" },
  { name: "하늘빛", hex: "#9FC3DA" },
];

/**
 * 이야기의 한 화면.
 * 문장은 모두 기획자가 쓴 것 그대로이며(src/lib/brand.ts), 여기서는 어느 화면에 어떻게 놓을지만 정한다.
 * 사진은 기획자가 직접 찍어 건넨 남산의 사진만 쓴다. 맞는 사진이 없는 장면은 글만 보여 준다
 * (복지콜 택시, 배려의 길, 보행 장애물의 사진은 받은 것이 없다. 다른 사진이나 그린 그림으로 채우지 않는다).
 */
interface Screen {
  id: string;
  /** light 는 낮의 남산, dark 는 남산 밖의 길(어둠). 어둠은 시야의 재현이 아니라 보행 장벽의 상징이다. */
  tone: "light" | "dark";
  title?: string;
  lines: readonly string[];
  /** 문장 하나를 화면 가운데에 크게 세운다(반전과 핵심 메시지). */
  solo?: boolean;
  photo?: { src: string; alt: string; width: number; height: number };
  /** 예전부터 있던 어둠의 장면: 첫마디, 네 줄, 전환 문장, 제목. */
  blackout?: boolean;
}

const scene = (id: string) => BRAND.escapeScenes.find((s) => s.id === id)!;

const SCREENS: Screen[] = [
  {
    id: "familiar",
    tone: "light",
    title: scene("familiar").title ?? undefined,
    lines: scene("familiar").lines,
    photo: { src: "/photos/originals/alley-tower.webp", alt: "붉은 벽돌 다세대주택과 전봇대 너머, 파란 하늘 아래 남산 꼭대기에 선 타워.", width: 922, height: 1536 },
  },
  { id: "another", tone: "light", title: scene("another").title ?? undefined, lines: scene("another").lines },
  // 반전의 한 문장은 혼자 세운다.
  { id: "turn", tone: "light", lines: [scene("turn").title ?? ""], solo: true },
  { id: "turn-story", tone: "light", lines: scene("turn").lines },
  { id: "question", tone: "dark", title: scene("question").title ?? undefined, lines: scene("question").lines },
  { id: "blackout", tone: "dark", lines: [BRAND.escapeFirst, ...BRAND.escapeLines], blackout: true },
  { id: "message", tone: "light", lines: scene("message").lines, solo: true },
  {
    id: "beyond",
    tone: "light",
    title: scene("beyond").title ?? undefined,
    lines: scene("beyond").lines,
    photo: { src: "/photos/originals/red-moon-city.webp", alt: "불 켜진 서울의 밤 위로 떠오른 붉은 달.", width: 1536, height: 1152 },
  },
];

const DARKNESS_NOTE = "이 어둠은 누군가의 시야를 재현한 것이 아닙니다. 걸음을 가로막는 도시의 장벽을 뜻합니다.";
const PHOTO_CREDIT = `사진: ${BRAND.seoullo} 로컬 에디터`;

function ColorPick({ label, name, value, onChange }: { label: string; name: string; value: string; onChange: (hex: string) => void }) {
  return (
    <fieldset className="outfit">
      <legend>{label}</legend>
      <div className="outfit-row">
        {COLORS.map((c) => (
          <label key={c.hex} className="outfit-swatch" title={c.name}>
            <input type="radio" name={name} checked={value === c.hex} onChange={() => onChange(c.hex)} />
            <span style={{ background: c.hex }} aria-hidden="true" />
            <span className="visually-hidden">{c.name}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * 남산탈출기: 온라인 남산을 즐긴 사람이 남산 너머를 바라볼 때 시작되는 이야기.
 * 익숙한 남산에서 시작해, 남산의 또 다른 풍경과 그 이유를 듣고, 남산 밖의 길을 돌아본 뒤, 남산 너머의 서울로 이어진다.
 *
 * - 한 화면에 한 장면. 넘기는 속도는 읽는 사람이 정한다(저절로 넘어가지 않는다).
 * - 누구도 동정의 대상으로 그리지 않는다. 남산이 유일하게 걸을 수 있는 곳이라고 단정하지 않는다.
 * - 어둠은 누군가의 시야를 재현한 것이 아니라, 걸음을 가로막는 도시의 장벽을 상징한다.
 * - 언제든 건너뛰거나 글로 한 번에 읽을 수 있다.
 */
export function EscapeFlow({ can3D }: { can3D: boolean }) {
  const closeOverlay = useGame((s) => s.closeOverlay);
  const openOverlay = useGame((s) => s.openOverlay);
  const enterSpace = useGame((s) => s.enterSpace);
  const saved = useJournal((s) => s.companion);
  const setCompanion = useJournal((s) => s.setCompanion);
  const markEscapeSeen = useJournal((s) => s.markEscapeSeen);
  const found = useJournal((s) => s.tutorialFound);

  const [stage, setStage] = useState<Stage>("story");
  const [index, setIndex] = useState(0);
  const [draft, setDraft] = useState<Companion>(() => saved ?? { type: "cane", handle: "#24382E", tip: "#C8553D" });

  if (stage === "story") {
    const screen = SCREENS[index];
    const last = index === SCREENS.length - 1;
    return (
      <main className={`story is-${screen.tone}${screen.solo ? " is-solo" : ""}`} aria-label={BRAND.escape}>
        <div className="story-inner">
          <p className="story-count" aria-label={`${SCREENS.length}장면 가운데 ${index + 1}번째`}>
            {index + 1} / {SCREENS.length}
          </p>
          {/* 장면이 바뀌면 통째로 새로 그려 문장이 처음부터 차례로 나타나게 한다. */}
          <div className="story-scene" key={screen.id} aria-live="polite">
            {screen.photo && (
              <figure className="story-photo">
                {/* 기획자가 직접 찍은 사진을 색과 구도 그대로 쓴다. 칸에 맞춰 위아래만 가린다. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={screen.photo.src} alt={screen.photo.alt} width={screen.photo.width} height={screen.photo.height} />
                <figcaption>{PHOTO_CREDIT}</figcaption>
              </figure>
            )}
            {screen.title && <h1 className="story-title">{screen.title}</h1>}
            <div className="story-lines">
              {screen.lines.map((line, i) => (
                <p key={line} style={{ animationDelay: `${0.25 + i * 0.7}s` }}>
                  {line}
                </p>
              ))}
              {screen.blackout && (
                <>
                  <p className="story-turn" style={{ animationDelay: `${0.25 + screen.lines.length * 0.7 + 0.4}s` }}>
                    {BRAND.escapeTurn}
                  </p>
                  <p className="story-name" style={{ animationDelay: `${0.25 + screen.lines.length * 0.7 + 1.4}s` }}>
                    {BRAND.escape}
                  </p>
                </>
              )}
            </div>
            {screen.blackout && <p className="story-note">{DARKNESS_NOTE}</p>}
          </div>

          <div className="story-actions">
            {last ? (
              <>
                <button
                  type="button"
                  className="story-next"
                  onClick={() => {
                    markEscapeSeen();
                    setStage("companion");
                  }}
                >
                  함께 걸을 동반자 고르기
                </button>
                <button
                  type="button"
                  className="story-quiet"
                  onClick={() => {
                    markEscapeSeen();
                    openOverlay("seoullo");
                  }}
                >
                  바로 {BRAND.seoullo} 열기
                </button>
              </>
            ) : (
              <button type="button" className="story-next" onClick={() => setIndex(index + 1)}>
                다음
              </button>
            )}
            {index > 0 && (
              <button type="button" className="story-quiet" onClick={() => setIndex(index - 1)}>
                이전
              </button>
            )}
          </div>
          <div className="story-more">
            <button type="button" className="story-link" onClick={() => setStage("story-text")}>
              글로 확인하기
            </button>
            {!last && (
              <button type="button" className="story-link" onClick={() => setStage("companion")}>
                건너뛰기
              </button>
            )}
            <button type="button" className="story-link" onClick={closeOverlay}>
              남산으로 돌아가기
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (stage === "story-text") {
    return (
      <main className="page is-cover">
        <div className="page-inner">
          <p className="page-brand">{BRAND.escape}</p>
          <h1>{BRAND.escape}, 글로 읽기</h1>
          {BRAND.escapeScenes.map((s) => (
            <section key={s.id} className="story-text">
              {s.title && <h2>{s.title}</h2>}
              {s.lines.map((line) => (
                <p key={line}>{line}</p>
              ))}
              {s.id === "question" && (
                <>
                  <p className="story-text-old">{BRAND.escapeLines.join(" ")}</p>
                  <p className="story-text-old">{BRAND.escapeTurn}</p>
                </>
              )}
            </section>
          ))}
          <div className="flow-actions">
            <button
              type="button"
              className="button-primary"
              onClick={() => {
                markEscapeSeen();
                setStage("companion");
              }}
            >
              함께 걸을 동반자 고르기
            </button>
            <button type="button" className="button-quiet" onClick={() => setStage("story")}>
              장면으로 돌아가기
            </button>
            <button type="button" className="button-quiet" onClick={closeOverlay}>
              남산으로 돌아가기
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (stage === "companion") {
    return (
      <main className="page is-cover">
        <div className="page-inner">
          <p className="page-brand">{BRAND.escape}</p>
          <h1>누구와 함께 걸을까요?</h1>
          <p className="page-lead">남산 너머의 길을 함께 걸을 동반자를 고릅니다. 언제든 바꿀 수 있습니다.</p>

          <div className="walk-list" role="radiogroup" aria-label="동반자">
            <label className={`walk-card${draft.type === "cane" ? " is-on" : ""}`}>
              <input type="radio" name="companion" checked={draft.type === "cane"} onChange={() => setDraft({ ...draft, type: "cane" })} />
              <span className="walk-name">흰지팡이</span>
              <span className="walk-desc is-lines">
                <span>길의 모양을 먼저 읽어 주는 도구.</span>
                <span>본체는 흰색이고, 손잡이와 끝부분의 색을 고릅니다.</span>
              </span>
            </label>
            <label className={`walk-card${draft.type === "dog" ? " is-on" : ""}`}>
              <input type="radio" name="companion" checked={draft.type === "dog"} onChange={() => setDraft({ ...draft, type: "dog" })} />
              <span className="walk-name">안내견</span>
              <span className="walk-desc is-lines">
                <span>곁에서 반걸음 앞서 걷는 동반자.</span>
                <span>꾸미거나 모으는 대상이 아닙니다.</span>
              </span>
            </label>
          </div>

          {draft.type === "cane" && (
            <div className="cane-pick">
              <svg viewBox="0 0 220 44" role="img" aria-label="고른 색의 흰지팡이">
                <rect x="6" y="18" width="46" height="9" rx="4.5" fill={draft.handle} />
                <rect x="50" y="19.5" width="142" height="6" fill="#F7F7F2" stroke="#C9CFC2" strokeWidth="1" />
                <rect x="190" y="18.5" width="24" height="8" rx="4" fill={draft.tip} />
              </svg>
              <ColorPick label="손잡이 색" name="cane-handle" value={draft.handle} onChange={(handle) => setDraft({ ...draft, handle })} />
              <ColorPick label="끝부분 색" name="cane-tip" value={draft.tip} onChange={(tip) => setDraft({ ...draft, tip })} />
            </div>
          )}

          <div className="flow-actions">
            <button
              type="button"
              className="button-primary"
              onClick={() => {
                setCompanion(draft);
                markEscapeSeen();
                setStage("ready");
              }}
            >
              {draft.type === "cane" ? "흰지팡이와 함께 걷기" : "안내견과 함께 걷기"}
            </button>
            <button type="button" className="button-quiet" onClick={closeOverlay}>
              남산으로 돌아가기
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (stage === "text") {
    return (
      <main className="page is-cover">
        <div className="page-inner">
          <p className="page-brand">{BRAND.escape}</p>
          <h1>남산 너머의 길, 글로 살펴보기</h1>
          <p className="notice">{TUTORIAL_NOTICE}</p>
          <ol className="page-list">
            {TUTORIAL_SPOTS.map((spot) => {
              const walk = walkInfo(spot.id);
              return (
                <li key={spot.id}>
                  <h3>
                    {walk?.number} {walk?.name}: {spot.title}
                  </h3>
                  <p>{spot.see}</p>
                  <p>{spot.why}</p>
                  <p className="note">{spot.real}</p>
                </li>
              );
            })}
          </ol>
          <div className="flow-actions">
            <button type="button" className="button-primary" onClick={() => openOverlay("seoullo")}>
              {BRAND.seoullo}에서 지역 고르기
            </button>
            <button type="button" className="button-quiet" onClick={() => setStage("ready")}>
              이전
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="page is-cover">
      <div className="page-inner">
        <p className="page-brand">{BRAND.escape}</p>
        <h1>남산 너머의 길</h1>
        <p className="page-lead">
          남산 밖의 평범한 보도를 걸으며 네 가지 길을 살펴봅니다. 끊어진 길, 이어지지 않는 길, 좁아진 길, 그리고 함께 걷는 길.
        </p>
        <p className="notice">{TUTORIAL_NOTICE}</p>
        {found.length > 0 && <p className="note">지금까지 네 가지 가운데 {Math.min(found.length, 4)}가지를 살펴봤습니다.</p>}
        <div className="flow-actions">
          {can3D && (
            <button type="button" className="button-primary" onClick={() => enterSpace("beyond")}>
              남산 너머의 길 걸어 보기
            </button>
          )}
          <button type="button" className={can3D ? "button-quiet" : "button-primary"} onClick={() => setStage("text")}>
            글로 살펴보기
          </button>
          <button type="button" className="button-quiet" onClick={() => openOverlay("seoullo")}>
            바로 {BRAND.seoullo} 열기
          </button>
        </div>
        <p>
          <button type="button" className="link-button" onClick={() => setStage("companion")}>
            동반자 다시 고르기
          </button>
        </p>
      </div>
    </main>
  );
}
