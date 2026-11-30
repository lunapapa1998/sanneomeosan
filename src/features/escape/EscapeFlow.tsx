"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { useGame } from "@/game/core/store";
import { getRegion } from "@/features/regions/content";
import { BRAND, walkInfo } from "@/lib/brand";
import { useJournal, type Companion } from "@/lib/journal";
import { openMission } from "@/features/seoullo/mission";
import { STORY_LABEL } from "./labels";
import { Prologue } from "./Prologue";
import { TUTORIAL_NOTICE, TUTORIAL_SPOTS } from "./tutorial";

/**
 * prologue: 18차 후속의 세 단계 프롤로그(블랙아웃 → 시선 전환 → 참여 연결, 기획자 확정 원고).
 * story: 검은 바탕의 이야기(복지콜 서사, 아홉 장면, 줄이거나 덮어쓰지 않는다). invite: 새로운 여정으로의 초대.
 * 그 뒤는 예전 그대로: 동반자 고르기 → 남산 너머의 길(튜토리얼) → 고른 동네의 미션.
 */
type Stage = "prologue" | "story" | "invite" | "story-text" | "companion" | "ready" | "text";

const COLORS = [
  { name: "먹빛", hex: "#24382E" },
  { name: "솔빛", hex: "#3F6B4F" },
  { name: "단풍빛", hex: "#C8553D" },
  { name: "볕빛", hex: "#F4D58D" },
  { name: "하늘빛", hex: "#9FC3DA" },
];

/**
 * 이야기의 한 화면. 18차: 검은 바탕과 흰 글씨만 쓴다(사진과 낮의 아이보리 화면을 뺐다, 지시 3-4 "불필요한 이미지 전환 제거").
 * 문장은 모두 기획자가 쓴 것 그대로이며(src/lib/brand.ts), 여기서는 어느 화면에 어떻게 놓을지만 정한다.
 */
interface Screen {
  id: string;
  title?: string;
  lines: readonly string[];
  /** 문장 하나를 화면 가운데에 크게 세운다(첫 문장, 반전, 핵심 메시지). */
  solo?: boolean;
  /**
   * "누군가에게는 남산 밖의 모든 길이 산입니다" 장면: 어둠의 뜻을 함께 둔다.
   * 18차 후속(18h 5): 이 장면 아래의 반전 문장과 예전 이름(남산탈출기)은 기획자 지시로 지웠다. 처음부터 있던 네 줄은 그대로다.
   */
  mountain?: boolean;
}

const scene = (id: string) => BRAND.escapeScenes.find((s) => s.id === id)!;

const SCREENS: Screen[] = [
  // 18차 3-4: 첫 문장은 홀로 세운다.
  { id: "opening", lines: [scene("familiar").title ?? ""], solo: true },
  { id: "familiar", lines: scene("familiar").lines },
  { id: "another", title: scene("another").title ?? undefined, lines: scene("another").lines },
  // 반전의 한 문장도 혼자 세운다.
  { id: "turn", lines: [scene("turn").title ?? ""], solo: true },
  { id: "turn-story", lines: scene("turn").lines },
  { id: "question", title: scene("question").title ?? undefined, lines: scene("question").lines },
  { id: "mountain", lines: BRAND.escapeLines, mountain: true },
  { id: "message", lines: scene("message").lines, solo: true },
  { id: "beyond", title: scene("beyond").title ?? undefined, lines: scene("beyond").lines },
];

const DARKNESS_NOTE = "이 어둠은 누군가의 시야를 재현한 것이 아닙니다. 걸음을 가로막는 도시의 장벽을 뜻합니다.";

/** 장면이 바뀔 때 앞 장면이 사라지는 시간(밀리초). */
const FADE_OUT = 420;

function reducedMotion(): boolean {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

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

function firstStage(arg: string | null): Stage {
  // 점검용: ?open=escape:story 는 프롤로그를 건너뛰고 이야기부터, ?open=escape:companion 은 동반자 고르기부터 연다.
  // ?open=escape 와 서울로가 여는 escape:prologue 는 새 프롤로그부터.
  if (arg === "story" || arg === "companion" || arg === "ready" || arg === "invite") return arg;
  return "prologue";
}

/**
 * 남산 이야기(예전 이름 "남산탈출기", 18차 후속에 이용자 화면에서 이름을 없앴다): 남산 너머의 동네를 만나려는 순간 시작되는 이야기.
 * 18차: 서울로에서 잠긴 동네를 처음 열어 보려 할 때 자연스럽게 어두워지며 시작된다(지역을 먼저 고른다).
 * 18차 후속(18h 4·5): 세 단계 프롤로그 → (메인 버튼) 검은 바탕의 이야기 아홉 장면 → 초대 → 동반자 → 길찾기 튜토리얼 → 고른 동네의 미션.
 * 프롤로그의 보조 링크는 창을 닫고 남산둘레길로 간다. 기존 이야기의 장면과 문장은 하나도 줄이지 않았다.
 *
 * - 이야기는 읽는 사람이 넘긴다(저절로 넘어가지 않는다). 앞 장면으로 돌아가거나, 건너뛰거나, 글로 한 번에 읽을 수 있다.
 * - 누구도 동정의 대상으로 그리지 않는다. 남산이 유일하게 걸을 수 있는 곳이라고 단정하지 않는다.
 * - 어둠은 누군가의 시야를 재현한 것이 아니라, 걸음을 가로막는 도시의 장벽을 상징한다.
 * - 고른 동네(journal.destination)는 튜토리얼 내내 기억하고, 끝나면 그 동네의 미션으로 바로 잇는다(지시 4).
 */
export function EscapeFlow({ can3D }: { can3D: boolean }) {
  const closeOverlay = useGame((s) => s.closeOverlay);
  const openOverlay = useGame((s) => s.openOverlay);
  const enterSpace = useGame((s) => s.enterSpace);
  const overlayArg = useGame((s) => s.overlayArg);
  const saved = useJournal((s) => s.companion);
  const setCompanion = useJournal((s) => s.setCompanion);
  const markEscapeSeen = useJournal((s) => s.markEscapeSeen);
  const found = useJournal((s) => s.tutorialFound);
  const destination = useJournal((s) => s.destination);
  const region = getRegion(destination);

  const [stage, setStage] = useState<Stage>(() => firstStage(overlayArg));
  const [index, setIndex] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [draft, setDraft] = useState<Companion>(() => saved ?? { type: "cane", handle: "#24382E", tip: "#C8553D" });
  const timer = useRef<number | null>(null);
  const nextRef = useRef<HTMLButtonElement>(null);

  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
    },
    [],
  );

  /** 앞 장면을 천천히 지운 뒤 다음으로 넘어간다(움직임 감소 설정이면 바로). */
  const fadeTo = useCallback((next: () => void) => {
    if (timer.current) return;
    if (reducedMotion()) return next();
    setLeaving(true);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      setLeaving(false);
      next();
    }, FADE_OUT);
  }, []);

  const forward = useCallback(() => {
    if (index < SCREENS.length - 1) fadeTo(() => setIndex(index + 1));
    else
      fadeTo(() => {
        // 이야기를 끝까지 읽은(또는 건너뛴) 여행자에게는 같은 프롤로그를 다시 강제하지 않는다(지시 3-6).
        markEscapeSeen();
        setStage("invite");
      });
  }, [fadeTo, index, markEscapeSeen]);

  const backward = useCallback(() => {
    if (index > 0) fadeTo(() => setIndex(index - 1));
  }, [fadeTo, index]);

  // 초대 화면이 뜨면 동반자 고르기에 초점을 둔다(키보드와 화면 읽기 프로그램).
  useEffect(() => {
    if (stage === "invite") nextRef.current?.focus({ preventScroll: true });
  }, [stage]);

  // 이야기가 시작되면 "다음"에 초점을 둔다(장면을 넘길 때마다 다시 두지 않는다. 버튼은 그대로 그 자리에 있다).
  useEffect(() => {
    if (stage === "story") nextRef.current?.focus({ preventScroll: true });
  }, [stage]);

  // 키보드: 오른쪽 화살표는 다음, 왼쪽 화살표는 이전.
  useEffect(() => {
    if (stage !== "story") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "ArrowRight") forward();
      else if (e.code === "ArrowLeft") backward();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [stage, forward, backward]);

  const skipStory = () => {
    markEscapeSeen();
    fadeTo(() => setStage("invite"));
  };

  if (stage === "prologue") {
    return (
      <Prologue
        label={STORY_LABEL}
        // 메인 버튼: 기존 이야기의 첫 장면부터(건너뛰기·이전·글로 확인하기가 그대로 있다).
        onStart={() => {
          setIndex(0);
          setStage("story");
        }}
        // 보조 링크: 창을 닫고 남산둘레길로. 이야기를 본 것으로 치지 않으므로, 다음에 잠긴 동네를 열면 프롤로그가 다시 열린다.
        onBack={() => enterSpace("dullegil")}
      />
    );
  }

  if (stage === "story") {
    const screen = SCREENS[index];
    const delay = (i: number) => ({ animationDelay: `${0.3 + i * 0.75}s` }) as CSSProperties;
    return (
      <main className={`story is-night${screen.solo ? " is-solo" : ""}${leaving ? " is-leaving" : ""}`} aria-label={STORY_LABEL}>
        <div className="story-progress" aria-hidden="true">
          <span style={{ width: `${((index + 1) / SCREENS.length) * 100}%` }} />
        </div>
        <div className="story-inner">
          <p className="visually-hidden">
            {SCREENS.length}장면 가운데 {index + 1}번째
          </p>
          {/* 장면이 바뀌면 통째로 새로 그려 문장이 처음부터 차례로 나타나게 한다. */}
          <div className="story-scene" key={screen.id} aria-live="polite">
            {screen.title && (
              <h1 className="story-title" style={delay(0)}>
                {screen.title}
              </h1>
            )}
            <div className="story-lines">
              {screen.lines.map((line, i) => (
                <p key={line} style={delay(i + (screen.title ? 1 : 0))}>
                  {line}
                </p>
              ))}
            </div>
            {screen.mountain && (
              <p className="story-note" style={delay(screen.lines.length + 0.6)}>
                {DARKNESS_NOTE}
              </p>
            )}
          </div>

          <div className="story-actions">
            {index > 0 && (
              <button type="button" className="story-quiet" onClick={backward}>
                이전
              </button>
            )}
            <button ref={nextRef} type="button" className="story-next" onClick={forward}>
              다음
            </button>
          </div>
          <div className="story-more">
            <button type="button" className="story-link" onClick={() => setStage("story-text")}>
              글로 확인하기
            </button>
            <button type="button" className="story-link" onClick={skipStory}>
              건너뛰기
            </button>
            <button type="button" className="story-link" onClick={closeOverlay}>
              남산으로 돌아가기
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (stage === "invite") {
    return (
      <main className={`story is-night is-solo is-invite${leaving ? " is-leaving" : ""}`} aria-label={STORY_LABEL}>
        <div className="story-inner">
          <div className="story-scene" aria-live="polite">
            <div className="story-lines">
              <p>{BRAND.escapeInvite}</p>
            </div>
            {region && (
              <p className="story-destination" style={{ animationDelay: "1.2s" }}>
                고른 동네 <strong>{region.name}</strong>
              </p>
            )}
          </div>
          <div className="story-actions">
            <button
              ref={nextRef}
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
                setIndex(SCREENS.length - 1);
                setStage("story");
              }}
            >
              이전
            </button>
          </div>
          <div className="story-more">
            <button type="button" className="story-link" onClick={() => setStage("story-text")}>
              글로 확인하기
            </button>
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
          <p className="page-brand">{BRAND.beyondCard}</p>
          <h1>{STORY_LABEL}, 글로 읽기</h1>
          {/* 18차 후속: 프롤로그의 글 대안. 기획자 원고를 화면과 같은 순서로 싣는다(헤드라인, 작은 설명, 본문, 안내 카피). */}
          <section className="story-text">
            <h2>{BRAND.seoulloPrologue.headline.join(" ")}</h2>
            <p className="note">{BRAND.seoulloPrologue.note}</p>
            {BRAND.seoulloPrologue.body.map((line) => (
              <p key={line}>{line}</p>
            ))}
            {BRAND.seoulloPrologue.guide.map((line) => (
              <p key={line} className="story-text-old">
                {line}
              </p>
            ))}
          </section>
          {BRAND.escapeScenes.map((s) => (
            <section key={s.id} className="story-text">
              {s.title && <h2>{s.title}</h2>}
              {s.lines.map((line) => (
                <p key={line}>{line}</p>
              ))}
              {s.id === "question" && (
                <>
                  <p className="story-text-old">{BRAND.escapeLines.join(" ")}</p>
                  <p className="note">{DARKNESS_NOTE}</p>
                </>
              )}
            </section>
          ))}
          <section className="story-text">
            <h2>{BRAND.escapeInvite}</h2>
          </section>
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
          <p className="page-brand">{BRAND.beyondCard}</p>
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

  // 튜토리얼을 마친 뒤(또는 건너뛸 때) 갈 곳: 고른 동네가 있으면 그 동네의 미션, 없으면 서울로의 지역 고르기.
  const missionLabel = region ? `${region.name} 미션 시작하기` : `${BRAND.seoullo}에서 지역 고르기`;
  const toMission = () => openMission(region?.id ?? null);

  if (stage === "text") {
    return (
      <main className="page is-cover">
        <div className="page-inner">
          <p className="page-brand">{BRAND.beyondCard}</p>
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
            <button type="button" className="button-primary" onClick={toMission}>
              {missionLabel}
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
        <p className="page-brand">{BRAND.beyondCard}</p>
        <h1>남산 너머의 길</h1>
        {region && (
          <p className="escape-destination">
            고른 동네 <strong>{region.name}</strong>
          </p>
        )}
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
          <button type="button" className="button-quiet" onClick={region ? toMission : () => openOverlay("seoullo")}>
            {region ? `바로 ${region.name} 미션 시작하기` : `바로 ${BRAND.seoullo} 열기`}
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
