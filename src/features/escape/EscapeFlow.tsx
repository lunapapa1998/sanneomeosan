"use client";

import { useEffect, useState } from "react";
import { useGame } from "@/game/core/store";
import { BRAND, walkInfo } from "@/lib/brand";
import { useJournal, type Companion } from "@/lib/journal";
import { prefersReducedMotion } from "@/lib/webgl";
import { TUTORIAL_NOTICE, TUTORIAL_SPOTS } from "./tutorial";

type Stage = "intro" | "companion" | "ready" | "text";

const COLORS = [
  { name: "먹빛", hex: "#24382E" },
  { name: "솔빛", hex: "#3F6B4F" },
  { name: "단풍빛", hex: "#C8553D" },
  { name: "볕빛", hex: "#F4D58D" },
  { name: "하늘빛", hex: "#9FC3DA" },
];

/** 문장이 하나씩 나타나는 간격(밀리초). 마지막 두 개는 전환 문장과 제목. */
const BEATS = [0, 2600, 5000, 7400, 9800, 13000, 16200];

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
 * 남산탈출기: 온라인 남산을 즐긴 사람이 남산 너머를 바라볼 때 시작되는 숨겨진 이야기.
 * 어둠은 누군가의 시야를 재현한 것이 아니라, 걸음을 가로막는 도시의 장벽을 상징한다.
 * 언제든 건너뛰거나 글로 한 번에 읽을 수 있다.
 */
export function EscapeFlow({ can3D }: { can3D: boolean }) {
  const closeOverlay = useGame((s) => s.closeOverlay);
  const openOverlay = useGame((s) => s.openOverlay);
  const enterSpace = useGame((s) => s.enterSpace);
  const saved = useJournal((s) => s.companion);
  const setCompanion = useJournal((s) => s.setCompanion);
  const markEscapeSeen = useJournal((s) => s.markEscapeSeen);
  const found = useJournal((s) => s.tutorialFound);

  const [stage, setStage] = useState<Stage>("intro");
  // 모션 감소를 켠 방문자에게는 처음부터 글 전체를 보여 준다.
  const [shown, setShown] = useState(() => (prefersReducedMotion() ? BEATS.length : 1));
  const [draft, setDraft] = useState<Companion>(() => saved ?? { type: "cane", handle: "#24382E", tip: "#C8553D" });

  useEffect(() => {
    if (stage !== "intro" || shown >= BEATS.length) return;
    const timer = window.setTimeout(() => setShown((n) => n + 1), BEATS[shown] - BEATS[shown - 1]);
    return () => window.clearTimeout(timer);
  }, [stage, shown]);

  const lines = [BRAND.escapeFirst, ...BRAND.escapeLines];
  const all = shown >= BEATS.length;

  if (stage === "intro") {
    return (
      <main className="blackout" aria-label={BRAND.escape}>
        <div className="blackout-inner">
          <div className="blackout-lines" aria-live="polite">
            {lines.map((line, i) => (
              <p key={line} className={i < shown ? "is-on" : ""}>
                {line}
              </p>
            ))}
            <p className={`blackout-turn${shown > lines.length ? " is-on" : ""}`}>{BRAND.escapeTurn}</p>
            <h1 className={all ? "is-on" : ""}>{BRAND.escape}</h1>
          </div>
          {all && (
            <p className="blackout-note">
              이 어둠은 누군가의 시야를 재현한 것이 아닙니다. 걸음을 가로막는 도시의 장벽을 뜻합니다.
            </p>
          )}
          <div className="blackout-actions">
            {all ? (
              <button type="button" className="button-primary" onClick={() => setStage("companion")}>
                함께 걸을 동반자 고르기
              </button>
            ) : (
              <>
                <button type="button" className="button-ghost" onClick={() => setShown(BEATS.length)}>
                  글로 확인하기
                </button>
                <button type="button" className="button-ghost" onClick={() => setStage("companion")}>
                  건너뛰기
                </button>
              </>
            )}
            <button type="button" className="button-ghost" onClick={closeOverlay}>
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
              <span className="walk-desc">길의 모양을 먼저 읽어 주는 도구. 본체는 흰색이고, 손잡이와 끝부분의 색을 고릅니다.</span>
            </label>
            <label className={`walk-card${draft.type === "dog" ? " is-on" : ""}`}>
              <input type="radio" name="companion" checked={draft.type === "dog"} onChange={() => setDraft({ ...draft, type: "dog" })} />
              <span className="walk-name">안내견</span>
              <span className="walk-desc">곁에서 반걸음 앞서 걷는 동반자. 꾸미거나 모으는 대상이 아닙니다.</span>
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
              {BRAND.seoullo} 열기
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
