import { create } from "zustand";
import {
  CAIRN_MAX,
  DEFAULT_PROFILE,
  loadProfile,
  saveProfile,
  type OutfitId,
  type Profile,
} from "@/lib/profile";
import { ambience } from "./ambience";
import type { ActivityInteractable, EnvironmentPreset, Interactable, SignInteractable, SpaceId } from "./types";

export type Phase = "entry" | "playing";
export type Quality = "high" | "low";
/**
 * 3D 무대 위에 뜨는 큰 화면.
 * spaces 공간 선택 / escape 남산탈출기 / seoullo 서울路 / journey 나의 서울路
 */
export type Overlay = null | "spaces" | "escape" | "seoullo" | "journey";

interface GameState {
  phase: Phase;
  spaceId: SpaceId;
  overlay: Overlay;
  /** 큰 화면에 넘기는 값(예: 지역 id). */
  overlayArg: string | null;
  profile: Profile;
  profileLoaded: boolean;

  interactables: Interactable[];
  /** 지금 행동할 수 있을 만큼 가까운 대상. */
  nearbyId: string | null;
  /** 자리 잡은 대상(벤치에 앉음, 침대의자에 누움 등). */
  seatedId: string | null;
  /** 진행 중인 활동 이름. 공간의 Overlay가 이 값으로 화면을 고른다. */
  activity: string | null;
  /** 열려 있는 안내판. */
  sign: SignInteractable | null;
  menuOpen: boolean;
  /** 한 번이라도 걸어 봤는지(조작 안내를 거두는 기준). */
  hasMoved: boolean;
  touch: boolean;
  quality: Quality;
  /** 잠깐 보였다 사라지는 한 줄 알림. */
  toast: { text: string; key: number } | null;
  /** 풍경만 보이도록 화면 UI를 숨긴 상태. */
  uiHidden: boolean;
  /** 공간이 기본 하늘과 빛을 덮어쓸 때(계절 등). */
  environment: EnvironmentPreset | null;
  /** 현재 공간이 등록한 action 함수들. */
  actions: Record<string, () => void>;

  hydrate: () => void;
  updateProfile: (patch: Partial<Profile>) => void;
  /** 소리를 켜고 끈다. 반드시 사용자의 클릭·터치 안에서 부른다. */
  setSound: (on: boolean) => void;
  /** 소리 크기 0..1. 0이면 끈 것으로 본다. */
  setVolume: (volume: number) => void;
  /** 입장 화면을 지나 공간 선택으로. */
  enter: (nickname: string, outfit: OutfitId) => void;
  /** 공간으로 들어간다. 같은 공간이면 메뉴만 닫는다. */
  enterSpace: (id: SpaceId) => void;
  openOverlay: (overlay: Exclude<Overlay, null>, arg?: string | null) => void;
  closeOverlay: () => void;
  setInteractables: (list: Interactable[]) => void;
  setActions: (actions: Record<string, () => void>) => void;
  setNearby: (id: string | null) => void;
  interact: () => void;
  /** 걷거나 Esc를 눌러 일어난다. 잠긴 활동(탑승 중 등)에서는 무시된다. */
  standUp: () => void;
  /** 잠긴 활동까지 포함해 끝낸다. 공간의 Overlay가 부른다. */
  leaveActivity: () => void;
  closeSign: () => void;
  setMenuOpen: (open: boolean) => void;
  markMoved: () => void;
  setTouch: (touch: boolean) => void;
  setQuality: (quality: Quality) => void;
  showToast: (text: string) => void;
  setUiHidden: (hidden: boolean) => void;
  setEnvironment: (preset: EnvironmentPreset | null) => void;
  /** Esc 한 번으로 가장 위에 열린 것부터 닫는다. */
  dismiss: () => void;
}

let toastKey = 0;

const CLEARED = { nearbyId: null, seatedId: null, activity: null, sign: null, uiHidden: false } as const;

export const useGame = create<GameState>((set, get) => ({
  phase: "entry",
  spaceId: "dullegil",
  overlay: null,
  overlayArg: null,
  profile: { ...DEFAULT_PROFILE },
  profileLoaded: false,

  interactables: [],
  nearbyId: null,
  seatedId: null,
  activity: null,
  sign: null,
  menuOpen: false,
  hasMoved: false,
  touch: false,
  quality: "high",
  toast: null,
  uiHidden: false,
  environment: null,
  actions: {},

  hydrate: () => {
    if (get().profileLoaded) return;
    set({ profile: loadProfile(), profileLoaded: true });
  },

  updateProfile: (patch) => {
    const profile = { ...get().profile, ...patch };
    saveProfile(profile);
    set({ profile });
  },

  setSound: (on) => {
    get().updateProfile({ soundOn: on });
    ambience.setVolume(get().profile.volume);
    ambience.setEnabled(on);
  },
  setVolume: (volume) => {
    const v = Math.max(0, Math.min(1, volume));
    get().updateProfile(v > 0 ? { volume: v, soundOn: true } : { soundOn: false });
    ambience.setVolume(get().profile.volume);
    ambience.setEnabled(v > 0);
  },

  enter: (nickname, outfit) => {
    const prev = get().profile;
    const profile = { ...prev, nickname: nickname.trim(), outfit, visits: prev.visits + 1 };
    saveProfile(profile);
    set({ profile, overlay: "spaces", overlayArg: null });
  },

  enterSpace: (id) => {
    const s = get();
    if (s.phase === "playing" && s.spaceId === id) {
      set({ overlay: null, overlayArg: null, menuOpen: false });
      return;
    }
    set({ ...CLEARED, spaceId: id, phase: "playing", overlay: null, overlayArg: null, menuOpen: false, environment: null });
  },

  openOverlay: (overlay, arg = null) => set({ overlay, overlayArg: arg, menuOpen: false, uiHidden: false }),
  closeOverlay: () => {
    // 아직 공간에 들어가기 전이면 공간 선택으로 돌아간다.
    const s = get();
    if (s.phase === "entry" && s.overlay !== "spaces") set({ overlay: "spaces", overlayArg: null });
    else set({ overlay: null, overlayArg: null });
  },

  setInteractables: (list) => set({ ...CLEARED, interactables: list }),
  setActions: (actions) => set({ actions }),

  setNearby: (id) => {
    if (get().nearbyId === id) return;
    const patch: Partial<GameState> = { nearbyId: id };
    // 안내판에서 멀어지면 글도 함께 접는다.
    const sign = get().sign;
    if (sign && sign.id !== id) patch.sign = null;
    set(patch);
  },

  interact: () => {
    const s = get();
    if (s.phase !== "playing" || s.overlay) return;
    if (s.seatedId) {
      s.standUp();
      return;
    }
    const target = s.interactables.find((i) => i.id === s.nearbyId);
    if (!target || target.enabled === false) return;
    if (target.kind === "seat") {
      set({ seatedId: target.id, activity: null, sign: null });
    } else if (target.kind === "activity") {
      set({ seatedId: target.id, activity: target.activity, sign: null });
    } else if (target.kind === "action") {
      s.actions[target.action]?.();
    } else if (target.kind === "sign") {
      set({ sign: s.sign?.id === target.id ? null : target });
    } else if (target.kind === "cairn") {
      if (s.profile.cairnStones >= CAIRN_MAX) {
        s.showToast("돌탑이 충분히 높아졌어요.");
        return;
      }
      const cairnStones = s.profile.cairnStones + 1;
      s.updateProfile({ cairnStones });
      s.showToast(`돌을 하나 올렸어요. 지금까지 ${cairnStones}개.`);
    }
  },

  standUp: () => {
    const s = get();
    if (!s.seatedId) return;
    const current = s.interactables.find((i) => i.id === s.seatedId) as ActivityInteractable | undefined;
    if (current?.kind === "activity" && current.locked) return;
    set({ seatedId: null, activity: null, uiHidden: false });
  },
  leaveActivity: () => set({ seatedId: null, activity: null, uiHidden: false }),
  closeSign: () => set({ sign: null }),
  setMenuOpen: (open) => set({ menuOpen: open }),
  markMoved: () => {
    if (!get().hasMoved) set({ hasMoved: true });
  },
  setTouch: (touch) => {
    if (get().touch !== touch) set({ touch });
  },
  setQuality: (quality) => {
    if (get().quality !== quality) set({ quality });
  },
  showToast: (text) => set({ toast: { text, key: ++toastKey } }),
  setUiHidden: (hidden) => set({ uiHidden: hidden }),
  setEnvironment: (preset) => set({ environment: preset }),

  dismiss: () => {
    const s = get();
    if (s.menuOpen) set({ menuOpen: false });
    else if (s.overlay === "spaces" && s.phase === "playing") set({ overlay: null });
    else if (s.overlay) return; // 큰 화면은 자기 안의 닫기 버튼으로 닫는다.
    else if (s.uiHidden) set({ uiHidden: false });
    else if (s.sign) set({ sign: null });
    else if (s.seatedId) s.standUp();
  },
}));

/**
 * 캐릭터와 카메라가 매 프레임 주고받는 값.
 * 화면 UI가 구독할 필요가 없으므로 React 바깥에 둔다.
 */
export const live = {
  playerX: 0,
  playerY: 0,
  playerZ: 0,
  heading: 0,
  /** 0..1, 걷는 정도. */
  moving: 0,
  cameraYaw: 0,
  /** 활동 중 카메라 구도. 없으면 일반 추적 카메라. */
  shot: null as ActivityInteractable | null,
};
