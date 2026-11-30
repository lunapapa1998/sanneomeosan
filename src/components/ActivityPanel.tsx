"use client";

import { useState, type ReactNode } from "react";
import { useGame } from "@/game/core/store";

/**
 * 활동 중에 쓰는 작은 화면(타이머, 기록 등)의 공통 틀.
 * 풍경을 가리지 않도록 화면 한쪽에 작게 뜨고, 접어 둘 수 있다.
 * 공간의 Overlay 컴포넌트가 이 틀 안에 자기 내용을 넣는다.
 */
export function ActivityPanel({
  title,
  children,
  collapsedLabel,
  wide,
  walking,
  defaultOpen,
}: {
  title: string;
  children: ReactNode;
  /** 접었을 때 보이는 한 줄(예: 남은 시간). 없으면 제목을 쓴다. */
  collapsedLabel?: string;
  wide?: boolean;
  /**
   * 걸어 다니는 동안에도 떠 있는 안내라면 true.
   * 터치 화면에서는 조이스틱과 겹치지 않게 위쪽에 두고, 처음에는 접어 둔다.
   */
  walking?: boolean;
  /** 처음에 펼쳐 둘지. 방문자가 직접 눌러서 연 내용이면 true. */
  defaultOpen?: boolean;
}) {
  const touch = useGame((s) => s.touch);
  const [open, setOpen] = useState(defaultOpen ?? !(walking && touch));
  return (
    <section
      className={`activity-panel${wide ? " is-wide" : ""}${walking ? " is-walking" : ""}${open ? "" : " is-collapsed"}`}
      aria-label={title}
    >
      <div className="activity-panel-head">
        <h2>{open ? title : (collapsedLabel ?? title)}</h2>
        {/* 16차: 마우스나 터치로 누른 뒤에는 초점을 내려놓는다. 초점이 남으면 걷기 키를 누르는 순간 브라우저가
            키보드 초점 테두리를 그려, 접힌 창의 "펼치기"에 검은 상자가 생겼다. 키보드(Enter·Space)로 누르면 초점을 그대로 둔다. */}
        <button
          type="button"
          className="link-button"
          onClick={(e) => {
            setOpen(!open);
            if (e.detail > 0) e.currentTarget.blur();
          }}
          aria-expanded={open}
        >
          {open ? "접기" : "펼치기"}
        </button>
      </div>
      {open && <div className="activity-panel-body">{children}</div>}
    </section>
  );
}

/** 풍경만 보이도록 화면 UI를 숨기는 버튼. 다시 보려면 화면 구석의 버튼이나 Esc. */
export function HideUiButton() {
  const setUiHidden = useGame((s) => s.setUiHidden);
  return (
    <button type="button" className="link-button" onClick={() => setUiHidden(true)}>
      화면 UI 숨기기
    </button>
  );
}

/** 소리 크기 조절. 여러 화면에서 함께 쓴다. */
export function VolumeControl({ id }: { id: string }) {
  const volume = useGame((s) => s.profile.volume);
  const soundOn = useGame((s) => s.profile.soundOn);
  const setVolume = useGame((s) => s.setVolume);
  const setSound = useGame((s) => s.setSound);
  return (
    <div className="volume">
      <label htmlFor={id}>소리 크기</label>
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        step={5}
        value={soundOn ? Math.round(volume * 100) : 0}
        onChange={(e) => setVolume(Number(e.target.value) / 100)}
      />
      <button type="button" className="link-button" onClick={() => setSound(!soundOn)} aria-pressed={!soundOn}>
        {soundOn ? "소리 끄기" : "소리 켜기"}
      </button>
    </div>
  );
}
