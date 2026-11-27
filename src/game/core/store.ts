import { create } from "zustand";
import {
  CAIRN_MAX,
  DEFAULT_PROFILE,
  loadProfile,
  saveProfile,
  type OutfitId,
  type Profile,
} from "@/lib/profile";
import type { Interactable, SignInteractable } from "./types";

export type Phase = "entry" | "playing";
export type Quality = "high" | "low";

interface GameState {
  phase: Phase;
  profile: Profile;
  profileLoaded: boolean;

  interactables: Interactable[];
  /** 지금 행동할 수 있을 만큼 가까운 대상. */
  nearbyId: string | null;
  /** 앉아 있는 자리. */
  seatedId: string | null;
  /** 열려 있는 안내판. */
  sign: SignInteractable | null;
  menuOpen: boolean;
  /** 한 번이라도 걸어 봤는지(조작 안내를 거두는 기준). */
  hasMoved: boolean;
  touch: boolean;
  quality: Quality;
  /** 잠깐 보였다 사라지는 한 줄 알림. */
  toast: { text: string; key: number } | null;

  hydrate: () => void;
  updateProfile: (patch: Partial<Profile>) => void;
  enter: (nickname: string, outfit: OutfitId) => void;
  setInteractables: (list: Interactable[]) => void;
  setNearby: (id: string | null) => void;
  interact: () => void;
  standUp: () => void;
  closeSign: () => void;
  setMenuOpen: (open: boolean) => void;
  markMoved: () => void;
  setTouch: (touch: boolean) => void;
  setQuality: (quality: Quality) => void;
  showToast: (text: string) => void;
  /** Esc 한 번으로 가장 위에 열린 것부터 닫는다. */
  dismiss: () => void;
}

let toastKey = 0;

export const useGame = create<GameState>((set, get) => ({
  phase: "entry",
  profile: { ...DEFAULT_PROFILE },
  profileLoaded: false,

  interactables: [],
  nearbyId: null,
  seatedId: null,
  sign: null,
  menuOpen: false,
  hasMoved: false,
  touch: false,
  quality: "high",
  toast: null,

  hydrate: () => {
    if (get().profileLoaded) return;
    set({ profile: loadProfile(), profileLoaded: true });
  },

  updateProfile: (patch) => {
    const profile = { ...get().profile, ...patch };
    saveProfile(profile);
    set({ profile });
  },

  enter: (nickname, outfit) => {
    const prev = get().profile;
    const profile = { ...prev, nickname: nickname.trim(), outfit, visits: prev.visits + 1 };
    saveProfile(profile);
    set({ profile, phase: "playing" });
  },

  setInteractables: (list) => set({ interactables: list, nearbyId: null, seatedId: null, sign: null }),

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
    if (s.phase !== "playing") return;
    if (s.seatedId) {
      set({ seatedId: null });
      return;
    }
    const target = s.interactables.find((i) => i.id === s.nearbyId);
    if (!target) return;
    if (target.kind === "seat") {
      set({ seatedId: target.id, sign: null });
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

  standUp: () => set({ seatedId: null }),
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

  dismiss: () => {
    const s = get();
    if (s.menuOpen) set({ menuOpen: false });
    else if (s.sign) set({ sign: null });
    else if (s.seatedId) set({ seatedId: null });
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
};
