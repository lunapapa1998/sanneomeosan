"use client";

import { useEffect, useRef, type ComponentType } from "react";
import { useGame } from "@/game/core/store";
import type { SpaceInfo } from "@/game/core/types";
import { VolumeControl } from "./ActivityPanel";
import { Joystick } from "./Joystick";
import { OutfitPicker } from "./OutfitPicker";

type IconName = "sound-on" | "sound-off" | "menu" | "close" | "map";

export function Icon({ name }: { name: IconName }) {
  const common = {
    width: 22,
    height: 22,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true,
  };
  if (name === "sound-on") {
    return (
      <svg {...common}>
        <path d="M4 9.5h3l4.5-3.5v12L7 14.5H4z" />
        <path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
      </svg>
    );
  }
  if (name === "sound-off") {
    return (
      <svg {...common}>
        <path d="M4 9.5h3l4.5-3.5v12L7 14.5H4z" />
        <path d="M16 9.5l5 5M21 9.5l-5 5" />
      </svg>
    );
  }
  if (name === "menu") {
    return (
      <svg {...common}>
        <path d="M5 7.5h14M5 12h14M5 16.5h14" />
      </svg>
    );
  }
  if (name === "map") {
    return (
      <svg {...common}>
        <path d="M3 18.5 9 5l4 8 2.5-4 5.5 9.5z" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
    </svg>
  );
}

/** 열린 판 안으로 초점을 옮기고, 닫히면 원래 자리로 돌려준다. */
function useFocusOnOpen(open: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    return () => previous?.focus?.();
  }, [open]);
  return ref;
}

interface Props {
  space: SpaceInfo;
  /** 공간이 제공하는 전용 화면(타이머 등). */
  SpaceOverlay?: ComponentType;
  onTextTour: () => void;
}

export function Hud({ space, SpaceOverlay, onTextTour }: Props) {
  const nearbyId = useGame((s) => s.nearbyId);
  const seatedId = useGame((s) => s.seatedId);
  const interactables = useGame((s) => s.interactables);
  const sign = useGame((s) => s.sign);
  const menuOpen = useGame((s) => s.menuOpen);
  const hasMoved = useGame((s) => s.hasMoved);
  const touch = useGame((s) => s.touch);
  const toast = useGame((s) => s.toast);
  const profile = useGame((s) => s.profile);
  const uiHidden = useGame((s) => s.uiHidden);
  const interact = useGame((s) => s.interact);
  const closeSign = useGame((s) => s.closeSign);
  const setMenuOpen = useGame((s) => s.setMenuOpen);
  const updateProfile = useGame((s) => s.updateProfile);
  const setSound = useGame((s) => s.setSound);
  const setUiHidden = useGame((s) => s.setUiHidden);
  const openOverlay = useGame((s) => s.openOverlay);

  const signRef = useFocusOnOpen(!!sign);
  const menuRef = useFocusOnOpen(menuOpen);

  const target = interactables.find((i) => i.id === (seatedId ?? nearbyId));
  const held = target && seatedId === target.id && (target.kind === "seat" || target.kind === "activity") ? target : null;
  let actionLabel: string | null = null;
  if (held) actionLabel = held.kind === "activity" && held.locked ? null : held.exitLabel;
  else if (target?.kind === "sign") actionLabel = sign ? "안내판 덮기" : target.label;
  else if (target) actionLabel = target.label;

  if (uiHidden) {
    return (
      <div className={`hud${touch ? " is-touch" : ""}`}>
        <button type="button" className="show-ui" onClick={() => setUiHidden(false)}>
          화면 UI 다시 보기
        </button>
      </div>
    );
  }

  const hint = touch
    ? "왼쪽 아래 동그라미를 밀면 걷고, 화면을 밀면 둘러봅니다."
    : "W A S D 또는 방향키로 걷고, 화면을 끌어 둘러봅니다.";

  return (
    <div className={`hud${touch ? " is-touch" : ""}`}>
      <header className="hud-place">
        <p className="hud-place-name">{space.name}</p>
        <p className="hud-place-time">{space.timeOfDay ? `${space.timeOfDay}, ${space.verb}` : space.verb}</p>
      </header>

      <div className="hud-tools">
        <button type="button" className="round-button" onClick={() => openOverlay("spaces")} aria-haspopup="dialog" aria-label="공간 선택 열기">
          <Icon name="map" />
        </button>
        <button
          type="button"
          className="round-button"
          onClick={() => setSound(!profile.soundOn)}
          aria-pressed={profile.soundOn}
          aria-label={profile.soundOn ? "소리 끄기" : "소리 켜기"}
        >
          <Icon name={profile.soundOn ? "sound-on" : "sound-off"} />
        </button>
        <button type="button" className="round-button" onClick={() => setMenuOpen(true)} aria-haspopup="dialog" aria-label="안내와 설정 열기">
          <Icon name="menu" />
        </button>
      </div>

      {!held && <Joystick />}

      {SpaceOverlay && <SpaceOverlay />}

      <div className="hud-bottom">
        {held?.restingLine && <p className="hud-line">{held.restingLine}</p>}
        {!held && !hasMoved && !actionLabel && <p className="hud-line hud-hint">{hint}</p>}
        {actionLabel && (
          <button type="button" className="action-button" onClick={interact}>
            <kbd aria-hidden="true">E</kbd>
            <span>{actionLabel}</span>
          </button>
        )}
      </div>

      <div className="hud-live" role="status" aria-live="polite">
        {toast && (
          <p key={toast.key} className="toast">
            {toast.text}
          </p>
        )}
        <span className="visually-hidden">{actionLabel ? `${actionLabel} 할 수 있습니다.` : ""}</span>
      </div>

      {sign && (
        <div ref={signRef} className="sheet" role="dialog" aria-label={sign.title} tabIndex={-1}>
          <div className="sheet-head">
            <h2>{sign.title}</h2>
            <button type="button" className="round-button is-plain" onClick={closeSign} aria-label="안내판 덮기">
              <Icon name="close" />
            </button>
          </div>
          {sign.body.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </div>
      )}

      {menuOpen && (
        <div className="scrim" onClick={() => setMenuOpen(false)}>
          <div ref={menuRef} className="sheet is-menu" role="dialog" aria-modal="true" aria-label="안내와 설정" tabIndex={-1} onClick={(e) => e.stopPropagation()}>
            <div className="sheet-head">
              <h2>안내와 설정</h2>
              <button type="button" className="round-button is-plain" onClick={() => setMenuOpen(false)} aria-label="닫기">
                <Icon name="close" />
              </button>
            </div>

            <h3>걷는 법</h3>
            <dl className="keys">
              <div>
                <dt>걷기</dt>
                <dd>W A S D, 방향키 / 터치: 왼쪽 아래 조이스틱</dd>
              </div>
              <div>
                <dt>빨리 걷기</dt>
                <dd>Shift를 누른 채 걷기</dd>
              </div>
              <div>
                <dt>둘러보기</dt>
                <dd>화면 끌기 / 마우스 휠로 멀리·가까이</dd>
              </div>
              <div>
                <dt>앉기·눕기·읽기</dt>
                <dd>가까이 가서 E 또는 화면 아래 버튼</dd>
              </div>
              <div>
                <dt>닫기·일어나기</dt>
                <dd>Esc</dd>
              </div>
            </dl>

            <h3>소리</h3>
            <VolumeControl id="menu-volume" />
            <p className="sheet-note">새소리와 바람 소리는 이 기기에서 바로 만들어 내는 소리입니다. 실제 남산에서 녹음한 소리가 아닙니다.</p>

            <h3>여행자</h3>
            <OutfitPicker name="menu-outfit" value={profile.outfit} onChange={(outfit) => updateProfile({ outfit })} />

            <h3>다르게 둘러보기</h3>
            <p>3D 화면을 쓰기 어렵다면 같은 공간을 글과 버튼으로 둘러볼 수 있습니다.</p>
            <div className="sheet-actions">
              <button
                type="button"
                className="button-quiet"
                onClick={() => {
                  setMenuOpen(false);
                  onTextTour();
                }}
              >
                글로 둘러보기
              </button>
              <button
                type="button"
                className="button-quiet"
                onClick={() => {
                  setMenuOpen(false);
                  setUiHidden(true);
                }}
              >
                화면 UI 숨기기
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
