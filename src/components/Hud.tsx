"use client";

import { useEffect, useRef, type ComponentType } from "react";
import { useGame } from "@/game/core/store";
import { useTogether } from "@/game/core/together";
import type { SpaceInfo } from "@/game/core/types";
import { VolumeControl } from "./ActivityPanel";
import { TeamStory } from "./TeamStory";
import { Joystick } from "./Joystick";
import { SquirrelTalk } from "./SquirrelTalk";
import { SQUIRREL_NAME, useSquirrel } from "@/game/core/squirrelState";
import { QUICK_ACTIONS } from "@/game/spaces/quick";
import { BRAND } from "@/lib/brand";
import { sharedContentOn } from "@/lib/travel";
import { useClockLabel } from "@/lib/clock";
import { useSnap } from "./Snapshot";

type IconName = "sound-on" | "sound-off" | "menu" | "close" | "map" | "camera";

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
  if (name === "camera") {
    return (
      <svg {...common}>
        <path d="M4 8.5h3.2l1.5-2.2h6.6l1.5 2.2H20v10H4z" />
        <circle cx="12" cy="13.2" r="3.2" />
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
  /** 순간 담기를 시작한다(3D 화면이 있을 때만). */
  onSnapshot?: () => void;
}

/**
 * 걷는 동안의 화면. 3D 공간이 주인공이고, UI는 네 귀퉁이와 아래 가운데에만 둔다.
 * 왼쪽 위: 지금 있는 곳 / 오른쪽 위: 어느 공간에서나 쓰는 공통 메뉴(순간 담기, 장소 이동, 더보기)와 소리 / 아래 가운데: 이 공간에서 할 수 있는 일.
 * 공통 메뉴와 공간별 메뉴는 서로 다른 자리에 따로 있다(13차). 한 띠에 섞어 두지 않는다.
 */
export function Hud({ space, SpaceOverlay, onTextTour, onSnapshot }: Props) {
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
  const visit = useGame((s) => s.visit);
  const closeSign = useGame((s) => s.closeSign);
  const setMenuOpen = useGame((s) => s.setMenuOpen);
  const setSound = useGame((s) => s.setSound);
  const setUiHidden = useGame((s) => s.setUiHidden);
  const openOverlay = useGame((s) => s.openOverlay);
  const updateProfile = useGame((s) => s.updateProfile);
  const together = useTogether((s) => s.status);
  const peers = useTogether((s) => s.peers);
  // 이 공간에 나와 있는 날다람쥐의 수(0 또는 1). 점검에서 "한 마리뿐"임을 확인하는 데 쓴다.
  const squirrels = useSquirrel((s) => s.count);
  // 날다람쥐가 곁에서 건네는 한마디(말풍선). 화면을 보지 않는 이용자에게도 전한다.
  const cheer = useSquirrel((s) => s.cheer);
  const signRef = useFocusOnOpen(!!sign);
  const menuRef = useFocusOnOpen(menuOpen);
  const clock = useClockLabel();
  const immersive = useGame((s) => s.immersive);
  // 순간 담기의 촬영 모드에서는 공간의 작은 창(돌탑·침대 등)도 거둔다. 사진의 구도를 가리지 않게.
  const framing = useSnap((s) => s.phase === "frame");

  const target = interactables.find((i) => i.id === (seatedId ?? nearbyId));
  const held = target && seatedId === target.id && (target.kind === "seat" || target.kind === "activity") ? target : null;
  const locked = held?.kind === "activity" && held.locked;
  let actionLabel: string | null = null;
  if (held) actionLabel = locked ? null : held.exitLabel;
  else if (target?.kind === "sign") actionLabel = sign ? (target.closeLabel ?? "안내판 덮기") : target.label;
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

  // 16차: 명상과 사진 찍기에 몰입하는 동안에는 공통 메뉴, 아래 메뉴, 행동 안내, 날다람쥐의 대화를 거두고
  // 그 활동의 작은 조작(공간의 화면)과 화면 읽기 프로그램을 위한 알림만 남긴다.
  if (immersive) {
    return (
      <div className={`hud is-immersive${touch ? " is-touch" : ""}`}>
        {SpaceOverlay && !framing && <SpaceOverlay />}
        <div className="hud-live" role="status" aria-live="polite">
          {toast && (
            <p key={toast.key} className="toast">
              {toast.text}
            </p>
          )}
        </div>
      </div>
    );
  }

  const hint = touch ? "왼쪽 동그라미를 밀면 걷고, 화면을 밀면 둘러봅니다." : "W A S D 또는 방향키로 걷고, 화면을 끌어 둘러봅니다.";
  // 공동 콘텐츠가 닫혀 있으면 그쪽으로 가는 버튼은 보이지 않는다.
  const quick = (QUICK_ACTIONS[space.id] ?? []).filter((q) => sharedContentOn() || !(q.shared || q.needsShared));
  const open = (overlay: "traveler" | "journey" | "seoullo" | "album") => {
    setMenuOpen(false);
    openOverlay(overlay);
  };
  // 이 공간에서 할 일이 없거나(남산 너머) 탈것을 타는 동안에는 아래 메뉴를 그리지 않는다.
  const showBar = quick.length > 0 && !locked;

  return (
    <div
      className={`hud${showBar ? " has-bar" : ""}${touch ? " is-touch" : ""}`}
      data-squirrels={squirrels}
      onClick={(e) => {
        // 16차: 마우스나 터치로 누른 버튼은 초점을 내려놓는다. 초점이 남은 채 걷기 키를 누르면 브라우저가 그 버튼에
        // 키보드 초점 테두리를 그린다(접힌 창의 검은 상자와 같은 까닭). 키보드로 누른 경우(detail 0)는 그대로 둔다.
        if (e.detail === 0) return;
        const button = (e.target as HTMLElement).closest("button");
        if (button && document.activeElement === button) button.blur();
      }}
    >
      <header className="hud-place">
        <p className="hud-place-name">{space.name}</p>
        {/* 16차: 시간대와 동사("오전, 비우다") 대신 이 기기의 날짜와 시각. 네 공간 모두 같은 모양이다. */}
        <p className="hud-place-time" data-clock>{clock || " "}</p>
        {/* 실제로 연결된 여행자가 있을 때에만 보인다. */}
        {together === "online" && peers.length > 0 && <p className="hud-together">함께 {peers.length + 1}명</p>}
      </header>

      <div className="hud-tools">
        {/* 오른쪽 위: 모든 공간에서 똑같이 쓰는 공통 메뉴. 아래의 공간별 메뉴와 따로 움직인다. */}
        <nav className="hud-common" aria-label="공통 메뉴">
          {onSnapshot && (
            <button type="button" className="common-button" onClick={onSnapshot}>
              <Icon name="camera" />
              <span>순간 담기</span>
            </button>
          )}
          <button type="button" className="common-button" onClick={() => openOverlay("spaces")} aria-haspopup="dialog">
            <Icon name="map" />
            <span>장소 이동</span>
          </button>
          <button type="button" className="common-button" onClick={() => setMenuOpen(true)} aria-haspopup="dialog">
            <Icon name="menu" />
            <span>더보기</span>
          </button>
        </nav>
        <button
          type="button"
          className="round-button"
          onClick={() => setSound(!profile.soundOn)}
          aria-pressed={profile.soundOn}
          aria-label={profile.soundOn ? "소리 끄기" : "소리 켜기"}
        >
          <Icon name={profile.soundOn ? "sound-on" : "sound-off"} />
        </button>
      </div>

      {!held && <Joystick />}

      {SpaceOverlay && <SpaceOverlay />}
      <SquirrelTalk spaceId={space.id} />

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

      {/* 아래 가운데: 이 공간에서 할 수 있는 일만 둔다. 많으면 이 띠 안에서만 옆으로 민다. */}
      {showBar && (
        <nav className="hud-bar" aria-label="행동 메뉴">
          <div className="bar-scroll">
            {quick.map((q) => (
              <button
                key={q.label}
                type="button"
                className="bar-button is-space"
                onClick={() => {
                  q.before?.();
                  if (q.open) q.open();
                  else if (q.shared) openOverlay("shared", q.shared);
                  else visit(q.ids);
                }}
              >
                {q.label}
              </button>
            ))}
          </div>
        </nav>
      )}

      <div className="hud-live" role="status" aria-live="polite">
        {toast && (
          <p key={toast.key} className="toast">
            {toast.text}
          </p>
        )}
        {/* 16차: 행동 이름에 "할 수 있습니다"를 덧붙이지 않는다. 문장이 따로 있으면 그것을, 없으면 이름만 전한다. */}
        <span className="visually-hidden">{actionLabel ? (!held && target?.kind !== "sign" && target?.invite ? target.invite : actionLabel) : ""}</span>
        {cheer && (
          <span key={cheer.key} className="visually-hidden" data-squirrel-says>
            {SQUIRREL_NAME}: {cheer.text}
          </span>
        )}
      </div>

      {sign && (
        <div ref={signRef} className="sheet is-sign" role="dialog" aria-label={sign.title} tabIndex={-1}>
          <div className="sheet-head">
            <h2>{sign.title}</h2>
            <button type="button" className="round-button is-plain" onClick={closeSign} aria-label="안내판 덮기">
              <Icon name="close" />
            </button>
          </div>
          {/* 원고의 줄바꿈을 그대로 보여 준다. "※"로 시작하는 줄은 안전 안내라 본문과 구분해 작게 적는다. */}
          {sign.body.map((line) => (
            <p key={line} className={line.startsWith("※") ? "sheet-note sheet-caution" : "sheet-lines"}>
              {line}
            </p>
          ))}
        </div>
      )}

      {menuOpen && (
        <div className="scrim" onClick={() => setMenuOpen(false)}>
          <div ref={menuRef} className="sheet is-menu" role="dialog" aria-modal="true" aria-label="더보기" tabIndex={-1} onClick={(e) => e.stopPropagation()}>
            <div className="sheet-head">
              <h2>더보기</h2>
              <button type="button" className="round-button is-plain" onClick={() => setMenuOpen(false)} aria-label="닫기">
                <Icon name="close" />
              </button>
            </div>

            <div className="more-list">
              <button type="button" className="more-item" onClick={() => open("traveler")}>
                <span className="more-name">{BRAND.traveler}</span>
                <span className="more-note">옷과 하트 색, 머리 장식</span>
              </button>
              <button type="button" className="more-item" onClick={() => open("journey")}>
                <span className="more-name">{BRAND.journey}</span>
                <span className="more-note">모은 스탬프와 남긴 기록</span>
              </button>
              {/* 18차 후속(18h 20): 순간 담기로 보관한 사진. 공동 콘텐츠가 열린 환경에서만 보인다(서버에 두는 사진첩이라). */}
              {sharedContentOn() && (
                <button type="button" className="more-item" onClick={() => open("album")}>
                  <span className="more-name">나의 여행 사진첩</span>
                  <span className="more-note">순간 담기로 보관한 사진, 10장까지</span>
                </button>
              )}
              {/* 18차 후속(18h 1): 메뉴 이름은 직관적인 "남산 너머"로. 누르면 예전처럼 서울로의 지역 고르기가 열리고, 그 안의 브랜드명은 그대로다. */}
              <button type="button" className="more-item" onClick={() => open("seoullo")}>
                <span className="more-name">{BRAND.seoulloMenu}</span>
                <span className="more-note">{BRAND.seoulloMenuSub}</span>
              </button>
            </div>

            <details className="more-fold">
              <summary>함께 여행하는 사람들</summary>
              {together === "online" && (
                <>
                  <p>
                    지금 {space.name}에 {peers.length === 0 ? "다른 여행자가 없어요. 누군가 들어오면 여기에 보입니다." : `나를 포함해 ${peers.length + 1}명이 있어요.`}
                  </p>
                  {peers.length > 0 && (
                    <ul className="together-list">
                      <li>{profile.nickname || "여행자"} (나)</li>
                      {peers.map((p) => (
                        <li key={p.id}>{p.nickname}</li>
                      ))}
                    </ul>
                  )}
                </>
              )}
              {together === "connecting" && <p>같은 공간의 여행자를 찾고 있어요.</p>}
              {together === "offline" && <p>지금은 서버에 연결하지 못했어요. 혼자 걷는 데에는 문제가 없습니다. 연결되면 같은 공간의 여행자가 다시 보입니다.</p>}
              {together === "off" && (
                <p>
                  {profile.together
                    ? "지금은 함께 걷기가 연결되어 있지 않습니다. 연결되면 같은 공간에 실제로 접속해 있는 여행자만 보여 드립니다. 꾸며 낸 숫자는 보여 드리지 않습니다."
                    : "혼자 걷는 중입니다. 다른 여행자에게 내 모습이 보이지 않고, 나도 다른 여행자를 보지 않습니다."}
                </p>
              )}
              <p className="sheet-note">함께 걷는 동안에는 이름과 옷차림, 걷는 자리가 같은 공간의 여행자에게 보입니다. 대화나 친구 맺기는 없고, 자리는 저장하지 않습니다.</p>
              <button type="button" className="button-quiet" aria-pressed={profile.together} onClick={() => updateProfile({ together: !profile.together })}>
                {profile.together ? "혼자 걷기" : "함께 걷기"}
              </button>
            </details>

            <details className="more-fold">
              <summary>환경 설정</summary>
              <h3>소리</h3>
              <VolumeControl id="menu-volume" />
              <p className="sheet-note">새소리와 바람 소리는 이 기기에서 바로 만들어 내는 소리입니다. 실제 남산에서 녹음한 소리가 아닙니다.</p>
              <h3>걷는 법</h3>
              <dl className="keys">
                <div>
                  <dt>걷기</dt>
                  <dd>W A S D, 방향키 / 터치: 왼쪽 조이스틱</dd>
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
                  <dd>가까이 가서 E, 또는 화면 아래 행동 메뉴</dd>
                </div>
                <div>
                  <dt>닫기·일어나기</dt>
                  <dd>Esc</dd>
                </div>
              </dl>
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
            </details>

            <details className="more-fold">
              <summary>{BRAND.teamStory.title}</summary>
              <TeamStory />
            </details>
          </div>
        </div>
      )}
    </div>
  );
}
