"use client";

import { useEffect, useId, useRef, useState, type SyntheticEvent } from "react";
import { create } from "zustand";
import { ActivityPanel, HideUiButton } from "@/components/ActivityPanel";
import { SharedDoor, SharedOnly } from "@/features/shared/Entry";
import { useGame } from "@/game/core/store";
import { LIMITS, useJournal, type LoveLock } from "@/lib/journal";
import { DEFAULT_LOCK_COLOR, LOCK_COLORS, LOCK_MAX, lockColorName, SUMMIT_TEXT as T } from "./content";

/**
 * 사랑의 자물쇠를 쓰고, 내가 남긴 자물쇠를 다시 보고 지우는 화면.
 * 3D 화면의 활동 창과 글로 둘러보기가 같은 부품을 쓴다.
 * 기록은 journal(이 기기의 브라우저)에만 저장되고, 다른 사람의 자물쇠는 어디에도 보여 주지 않는다.
 */

interface DraftState {
  color: string;
  nameA: string;
  nameB: string;
  message: string;
  /** 활동 창에서 보고 있던 쪽. */
  tab: "write" | "mine";
  /** 방금 남긴 자물쇠(목록에서 표시해 준다). */
  freshId: string | null;
  patch: (values: Partial<Pick<DraftState, "color" | "nameA" | "nameB" | "message" | "tab" | "freshId">>) => void;
}

/**
 * 쓰던 내용. 화면 UI를 숨기거나 창을 접었다 펴도 지워지지 않도록 화면 바깥에 둔다.
 * 저장하기 전에는 기기에도 남기지 않는다.
 */
const useLockDraft = create<DraftState>((set) => ({
  color: DEFAULT_LOCK_COLOR,
  nameA: "",
  nameB: "",
  message: "",
  tab: "write",
  freshId: null,
  patch: (values) => set(values),
}));

function formatDay(at: string): string {
  const d = new Date(at);
  return Number.isNaN(d.getTime()) ? "" : `${d.getMonth() + 1}월 ${d.getDate()}일`;
}

/** 남산 너머의 서울로 이어지는 길. 남산탈출기를 이미 봤다면 서울路로 바로 간다. */
export function discoverBeyond(): void {
  useGame.getState().openOverlay(useJournal.getState().escapeSeen ? "seoullo" : "escape");
}

export function LockComposer({ onSaved }: { onSaved: (lock: LoveLock) => void }) {
  const id = useId();
  const color = useLockDraft((s) => s.color);
  const nameA = useLockDraft((s) => s.nameA);
  const nameB = useLockDraft((s) => s.nameB);
  const message = useLockDraft((s) => s.message);
  const patch = useLockDraft((s) => s.patch);
  const count = useJournal((s) => s.locks.length);
  const addLock = useJournal((s) => s.addLock);
  const [error, setError] = useState<string | null>(null);
  const first = useRef<HTMLInputElement>(null);
  const full = count >= LOCK_MAX;

  const submit = (e: SyntheticEvent) => {
    e.preventDefault();
    // 60개를 넘기면 저장소가 가장 오래된 것을 말없이 지우므로, 여기서 먼저 막고 이유를 알린다.
    if (full) {
      setError(T.locks.full);
      return;
    }
    const a = nameA.trim();
    const b = nameB.trim();
    if (!a && !b) {
      setError(T.locks.needName);
      first.current?.focus();
      return;
    }
    const lock = addLock({ color, nameA: a, nameB: b, message });
    setError(null);
    // 색은 그대로 두고 글만 비운다(같은 색으로 하나 더 남기기 쉽게).
    patch({ nameA: "", nameB: "", message: "", freshId: lock.id });
    onSaved(lock);
  };

  return (
    <form className="summit-form" onSubmit={submit} noValidate>
      <fieldset className="outfit">
        <legend>{T.locks.colorLegend}</legend>
        <div className="outfit-row summit-swatches">
          {LOCK_COLORS.map((c) => (
            <label key={c.id} className="outfit-swatch summit-swatch" title={c.name}>
              <input type="radio" name={`${id}-color`} value={c.hex} checked={color === c.hex} onChange={() => patch({ color: c.hex })} />
              <span style={{ background: c.hex }} aria-hidden="true" />
              <span className="visually-hidden">{c.name}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="summit-names">
        <label className="field">
          <span>{T.locks.nameA}</span>
          <input
            ref={first}
            type="text"
            value={nameA}
            maxLength={LIMITS.name}
            autoComplete="off"
            aria-invalid={error === T.locks.needName ? true : undefined}
            onChange={(e) => {
              patch({ nameA: e.target.value });
              if (error) setError(null);
            }}
          />
        </label>
        <span className="summit-heart" aria-hidden="true">
          ♥
        </span>
        <label className="field">
          <span>{T.locks.nameB}</span>
          <input
            type="text"
            value={nameB}
            maxLength={LIMITS.name}
            autoComplete="off"
            onChange={(e) => {
              patch({ nameB: e.target.value });
              if (error) setError(null);
            }}
          />
        </label>
      </div>

      <label className="field">
        <span>{T.locks.message}</span>
        <textarea
          value={message}
          maxLength={LIMITS.message}
          rows={2}
          placeholder={T.locks.messagePlaceholder}
          onChange={(e) => patch({ message: e.target.value })}
        />
      </label>

      {error && (
        <p className="summit-error" role="alert">
          {error}
        </p>
      )}
      {full && !error && <p className="note">{T.locks.full}</p>}

      <button type="submit" className="button-primary is-small">
        {T.locks.submit}
      </button>
      <p className="note">{T.locks.storage}</p>
    </form>
  );
}

export function MyLocks({
  onRemoved,
  onWriteMore,
  focusOnMount,
}: {
  onRemoved: () => void;
  /** 활동 창에서는 "하나 더 남기기"로 작성 쪽으로 돌아간다. */
  onWriteMore?: () => void;
  focusOnMount?: boolean;
}) {
  const locks = useJournal((s) => s.locks);
  const removeLock = useJournal((s) => s.removeLock);
  const freshId = useLockDraft((s) => s.freshId);
  const [asking, setAsking] = useState<string | null>(null);
  const wrap = useRef<HTMLDivElement>(null);

  // 저장하고 넘어왔을 때 키보드 초점이 사라지지 않게 목록으로 옮긴다.
  useEffect(() => {
    if (focusOnMount) wrap.current?.focus({ preventScroll: true });
  }, [focusOnMount]);

  const remove = (lockId: string) => {
    removeLock(lockId);
    setAsking(null);
    wrap.current?.focus({ preventScroll: true });
    onRemoved();
  };

  return (
    <div ref={wrap} className="summit-mine" tabIndex={-1} role="group" aria-label={`${T.locks.tabMine} ${locks.length}개`}>
      {locks.length === 0 ? (
        <p className="note">{T.locks.empty}</p>
      ) : (
        <ul className="summit-locks">
          {[...locks].reverse().map((lock) => {
            const names = [lock.nameA, lock.nameB].filter(Boolean);
            const title = names.join(", ");
            const meta = [formatDay(lock.at), lockColorName(lock.color), lock.id === freshId ? T.locks.justNow : ""].filter(Boolean).join(" · ");
            return (
              <li key={lock.id} className="summit-lock">
                <span className="summit-lock-chip" style={{ background: lock.color }} aria-hidden="true" />
                <div className="summit-lock-text">
                  <p className="summit-lock-names">
                    {names.map((name, i) => (
                      <span key={i}>
                        {i > 0 && (
                          <>
                            <span aria-hidden="true"> ♥ </span>
                            <span className="visually-hidden">, </span>
                          </>
                        )}
                        {name}
                      </span>
                    ))}
                  </p>
                  {lock.message && <p className="summit-lock-message">{lock.message}</p>}
                  <p className="note">{meta}</p>
                  {asking === lock.id && (
                    <div className="summit-lock-ask" role="group" aria-label={T.locks.removeAsk}>
                      <span>{T.locks.removeAsk}</span>
                      <button type="button" className="button-quiet is-small" onClick={() => remove(lock.id)}>
                        {T.locks.removeYes}
                      </button>
                      <button type="button" className="link-button" onClick={() => setAsking(null)}>
                        {T.locks.removeNo}
                      </button>
                    </div>
                  )}
                </div>
                {asking !== lock.id && (
                  <button type="button" className="link-button" aria-label={`${title} 자물쇠 ${T.locks.remove}`} onClick={() => setAsking(lock.id)}>
                    {T.locks.remove}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {onWriteMore && (
        <button type="button" className="button-quiet is-small" onClick={onWriteMore}>
          {locks.length === 0 ? T.locks.tabWrite : T.locks.writeMore}
        </button>
      )}
    </div>
  );
}

/** 하트 틀 앞에 섰을 때의 창. 쓰기와 내 자물쇠 보기를 나눠서 창이 풍경을 덜 가리게 한다. */
function LockFencePanel() {
  const tab = useLockDraft((s) => s.tab);
  const patch = useLockDraft((s) => s.patch);
  const count = useJournal((s) => s.locks.length);
  const showToast = useGame((s) => s.showToast);
  // 저장 직후에만 목록으로 초점을 옮긴다(탭을 직접 눌렀을 때는 누른 버튼에 그대로 둔다).
  const [justSaved, setJustSaved] = useState(false);
  const row = useRef<HTMLDivElement>(null);

  // 쓰기와 목록은 길이가 달라서, 바꿀 때마다 창을 맨 위로 되돌려 제목과 접기 버튼이 보이게 한다.
  useEffect(() => {
    row.current?.closest(".activity-panel")?.scrollTo(0, 0);
  }, [tab]);

  return (
    <ActivityPanel title={T.locks.title} collapsedLabel={count > 0 ? `${T.locks.title} ${count}개` : T.locks.title}>
      <div ref={row} className="choice-row" role="group" aria-label="자물쇠 화면 고르기">
        <button
          type="button"
          className="choice"
          aria-pressed={tab === "write"}
          onClick={() => {
            setJustSaved(false);
            patch({ tab: "write" });
          }}
        >
          {T.locks.tabWrite}
        </button>
        <button
          type="button"
          className="choice"
          aria-pressed={tab === "mine"}
          onClick={() => {
            setJustSaved(false);
            patch({ tab: "mine" });
          }}
        >
          {T.locks.tabMine}
          {count > 0 ? ` ${count}` : ""}
        </button>
      </div>
      {tab === "write" ? (
        <LockComposer
          onSaved={() => {
            showToast(T.locks.savedToast);
            setJustSaved(true);
            patch({ tab: "mine" });
          }}
        />
      ) : (
        <MyLocks
          focusOnMount={justSaved}
          onRemoved={() => showToast(T.locks.removedToast)}
          onWriteMore={() => {
            setJustSaved(false);
            patch({ tab: "write" });
          }}
        />
      )}
      <SharedOnly>
        <p className="note">
          여기에 건 자물쇠는 나만 봅니다. <SharedDoor kind="lock" label="다른 여행자가 남긴 마음 보기" small />
        </p>
      </SharedOnly>
      <HideUiButton />
    </ActivityPanel>
  );
}

function NightViewPanel() {
  return (
    <ActivityPanel title={T.view.title}>
      <p>{T.view.line}</p>
      <HideUiButton />
    </ActivityPanel>
  );
}

/** 남산 정상의 화면 UI: 난간에 서면 야경 창이, 하트 틀 앞에 서면 자물쇠 창이 뜬다. */
export function SummitOverlay() {
  const activity = useGame((s) => s.activity);
  if (activity === "night-view") return <NightViewPanel />;
  if (activity === "lock-fence") return <LockFencePanel />;
  return null;
}

/** 글로 둘러보기: 남산 정상. 3D 없이도 자물쇠를 남기고, 다시 보고, 지울 수 있다. */
export function SummitTour() {
  const [status, setStatus] = useState("");
  const places = [T.tower, T.view, T.bench];
  return (
    <>
      {T.intro.map((line) => (
        <p key={line}>{line}</p>
      ))}
      <ol className="page-list">
        {places.map((p) => (
          <li key={p.place}>
            <h3>{p.place}</h3>
            <p>{p.text}</p>
          </li>
        ))}
        <li>
          <h3>{T.locks.place}</h3>
          <p>{T.locks.text}</p>
          <p className="note">{T.locks.scenery}</p>
        </li>
        <li>
          <h3>{T.beyond.place}</h3>
          <p>{T.beyond.text}</p>
          <p>
            <button type="button" className="button-quiet is-small" onClick={discoverBeyond}>
              {T.beyond.label}
            </button>
          </p>
        </li>
      </ol>

      <SharedOnly>
        <h3>우리가 남긴 마음</h3>
        <p>다른 여행자와 함께 보는 자물쇠입니다. 아래의 사랑의 자물쇠는 나만 보는 기록이고, 여기로 넘어오지 않습니다.</p>
        <p>
          <SharedDoor kind="lock" label="다른 여행자가 남긴 마음 보기" />
        </p>
      </SharedOnly>

      <h3>{T.locks.title} 남기기</h3>
      <ActivityPanel title={T.locks.tabWrite}>
        <LockComposer onSaved={() => setStatus(T.locks.savedInline)} />
        <p className="note" role="status">
          {status}
        </p>
      </ActivityPanel>
      <ActivityPanel title={T.locks.tabMine}>
        <MyLocks onRemoved={() => setStatus(T.locks.removedToast)} />
      </ActivityPanel>
    </>
  );
}
