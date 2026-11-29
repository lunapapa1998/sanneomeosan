"use client";

import { useEffect } from "react";
import { callSquirrel, closeSquirrelTalk, SQUIRREL_NAME, SQUIRREL_TITLE, useSquirrel } from "@/game/core/squirrelState";
import type { SpaceId } from "@/game/core/types";

/**
 * 날다람쥐와의 대화. 걷던 공간 위에 작은 창으로 뜬다(화면을 넘기지 않는다).
 * 한 번에 한 마디씩 보여 주고, 언제든 닫을 수 있다. 닫으면 날다람쥐는 제자리로 돌아간다.
 */
export function SquirrelTalk({ spaceId }: { spaceId: SpaceId }) {
  const open = useSquirrel((s) => s.open);
  const near = useSquirrel((s) => s.near);
  const lines = useSquirrel((s) => s.lines);
  const index = useSquirrel((s) => s.index);
  const here = useSquirrel((s) => s.count > 0 && s.spaceId === spaceId);

  // Esc 로도 닫는다.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Escape") closeSquirrelTalk();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!here) return null;

  if (!open) {
    if (!near) return null;
    return (
      <button type="button" className="squirrel-call" onClick={callSquirrel}>
        {SQUIRREL_NAME}와 이야기하기
      </button>
    );
  }

  const last = index >= lines.length - 1;
  return (
    <section className="squirrel-talk" role="dialog" aria-label={`${SQUIRREL_NAME}와의 대화`}>
      <p className="squirrel-talk-name">
        {SQUIRREL_NAME} <span>{SQUIRREL_TITLE}</span>
      </p>
      <p className="squirrel-talk-line" aria-live="polite">
        {lines[index]}
      </p>
      <div className="squirrel-talk-actions">
        {!last && (
          <button type="button" className="button-primary is-small" onClick={() => useSquirrel.setState({ index: index + 1 })}>
            다음
          </button>
        )}
        <button type="button" className={last ? "button-primary is-small" : "button-quiet is-small"} onClick={closeSquirrelTalk}>
          {last ? "고마워요" : "닫기"}
        </button>
      </div>
    </section>
  );
}
