import { create } from "zustand";
import { acceptNickname, CAIRN_MAX, DEFAULT_PROFILE, loadProfile, saveProfile, type Profile } from "@/lib/profile";
import { randomNickname } from "@/lib/traveler";
import { ambience } from "./ambience";
import { attendSquirrel, cheerSquirrel, pickLine, useSquirrel } from "./squirrelState";
import { claimSeat, hasPeers, onSeatLost, peerSpots, seatHolder, seatRival, useTogether } from "./together";
import type { ActivityInteractable, CameraShot, EnvironmentPreset, FloorPose, Interactable, SignInteractable, SpaceId } from "./types";

export type Phase = "entry" | "playing";
export type Quality = "high" | "low";
/**
 * 3D 무대 위에 뜨는 큰 화면.
 * spaces 공간 선택 / escape 남산탈출기 / seoullo 서울로 / journey 나의 서울로 / traveler 나의 여행자
 * shared 여행자들이 함께 남기는 것(overlayArg 에 종류: forest, bookmark, lock, postcard)
 */
/** 18차 후속: album 나의 여행 사진첩, postbox 사진 우체통 앞에서 연 엽서 화면(엽서를 넣을 수 있는 곳은 여기뿐). */
export type Overlay = null | "spaces" | "escape" | "seoullo" | "journey" | "traveler" | "shared" | "album" | "postbox";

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
  /**
   * 몰입 상태(16차): 명상하거나 사진을 찍는 동안 위의 공통 메뉴와 아래 메뉴, 행동 안내, 날다람쥐를 잠시 거둔다.
   * "화면 UI 숨기기"와 달리 그 활동의 작은 조작만 남긴다. 활동이 끝나면 공간이 되돌린다.
   */
  immersive: boolean;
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
  /** 이름을 저장하고 떠난다. 공간을 주면 그곳으로 바로 들어간다. */
  enter: (nickname: string, spaceId?: SpaceId | null) => void;
  /** 화면 아래 행동 메뉴: 그 자리로 옮겨 가서 바로 앉거나 시작한다. */
  visit: (ids: string[]) => void;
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
  setImmersive: (on: boolean) => void;
  /**
   * 16차: 지금 선 자리에서 바닥에 앉는다(자유 명상). 이 자리에만 잠깐 있는 자리(MEDITATE_SPOT)를 만들어
   * 앉기·눕기와 같은 방식으로 다룬다. 걷거나 일어나면 그 자리는 사라진다. 이미 벤치·평상·침대에 있으면 아무것도 바꾸지 않는다.
   */
  sitHere: (pose: FloorPose) => boolean;
  /**
   * 17차: 명상처럼 "끝내기 전까지 자세를 지키는" 시간. 켜져 있으면 걷기 입력·E·Esc로 일어나지 않고,
   * 다른 자리로 옮겨 가지도 않는다. 끝낼 때는 그 활동이 직접 끈 뒤 standUp 을 부른다.
   */
  pinned: boolean;
  setPinned: (on: boolean) => void;
  setEnvironment: (preset: EnvironmentPreset | null) => void;
  /** Esc 한 번으로 가장 위에 열린 것부터 닫는다. */
  dismiss: () => void;
}

let toastKey = 0;

const CLEARED = { nearbyId: null, seatedId: null, activity: null, sign: null, uiHidden: false, immersive: false } as const;

/** 자유 명상의 자리(그 자리에만 잠깐 있는 상호작용 대상)의 이름. */
export const MEDITATE_SPOT = "meditate-here";
const withoutSpot = (list: Interactable[]) => list.filter((i) => i.id !== MEDITATE_SPOT);

/**
 * 16차: 다른 여행자가 이미 앉거나 누워 있는 자리인지. 함께 걷기로 받은 자리와 자세만 본다(서버에 저장하지 않는 값).
 * 동시에 같은 자리를 고르면 서로의 소식이 닿기 전이라 겹칠 수 있다(예약 제도는 두지 않는다, docs/DECISIONS.md B180).
 *
 * 18차: 다른 여행자가 "차지한 자리"로 알려 온 자리(seatHolder)도 차 있는 것으로 본다. 자세와 위치만 보면,
 * 막 눕는 중인 사람(아직 자리로 미끄러져 들어가는 중)은 기준점에서 0.45m 넘게 떨어져 있어 빈자리로 보였다.
 */
export function takenByOther(target: Interactable): boolean {
  if (sharedSeat(target) && seatHolder(target.id)) return true;
  return occupiedNearby(target);
}

/** 다른 여행자가 그 자리 가까이에 앉거나 누운 자세로 있는지(함께 걷기로 받은 자리와 자세). */
function occupiedNearby(target: Interactable): boolean {
  const spot = target.kind === "seat" ? target.seat : target.kind === "activity" ? target.anchor : null;
  if (!spot || target.id === MEDITATE_SPOT) return false;
  for (const peer of peerSpots.values()) {
    if (peer.pose === "stand" || peer.pose === "hidden") continue;
    if (Math.hypot(peer.x - spot.x, peer.z - spot.z) < 0.45) return true;
  }
  return false;
}
const TAKEN = "다른 여행자가 쉬고 있는 자리예요. 다른 자리를 찾아보세요.";
/** 17차: 거의 동시에 고른 자리를 다른 여행자가 차지했을 때. */
const TAKEN_JUST_NOW = "방금 다른 여행자가 먼저 앉았어요. 다른 자리를 찾아보세요.";
/** 다른 여행자가 있을 때, 앉기 전에 서로의 자리 소식을 기다리는 시간(ms). */
const CLAIM_WAIT = 800;

/** 여럿이 함께 쓰는 자리인지(차지하기가 필요한지). 그 자리에만 잠깐 있는 명상 자리와 탈것(잠긴 활동)은 뺀다. */
function sharedSeat(target: Interactable): boolean {
  if (target.id === MEDITATE_SPOT) return false;
  if (target.kind === "seat") return true;
  return target.kind === "activity" && !target.locked && target.pose !== "stand" && target.pose !== "hidden";
}

/**
 * 17차(지시 7-1): 자리에 앉기 전에 빈자리인지 확인한다. 다른 여행자가 같은 방에 있으면 내가 고른 자리를 먼저 알리고
 * 잠깐(CLAIM_WAIT) 기다린 뒤, 그사이 다른 여행자가 먼저 고른 것이 확인되면 앉지 않고 선 채로 알린다.
 * 혼자이거나 함께 걷기가 꺼져 있으면 기다리지 않고 바로 앉는다.
 *
 * 18차: 기다린 뒤의 판단에서는 "차지한 자리"를 서로 같은 자리로 알린 두 사람이 모두 물러서지 않도록,
 * 동시 규칙(seatRival)과 자세·위치(occupiedNearby)만 본다. 이미 알려진 남의 자리는 고르기 전에(takenByOther) 걸러진다.
 */
let claimTicket = 0;
function occupy(target: Interactable, sit: () => void): void {
  if (!sharedSeat(target) || !hasPeers()) {
    sit();
    return;
  }
  const ticket = ++claimTicket;
  claimSeat(target.id);
  window.setTimeout(() => {
    if (ticket !== claimTicket) return;
    const s = useGame.getState();
    if (seatRival(target.id) || occupiedNearby(target)) {
      claimSeat(s.seatedId);
      s.showToast(TAKEN_JUST_NOW);
      return;
    }
    if (s.phase !== "playing" || s.overlay) {
      claimSeat(s.seatedId);
      return;
    }
    sit();
  }, CLAIM_WAIT);
}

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
  pinned: false,
  activity: null,
  sign: null,
  menuOpen: false,
  hasMoved: false,
  touch: false,
  quality: "high",
  toast: null,
  uiHidden: false,
  immersive: false,
  environment: null,
  actions: {},

  hydrate: () => {
    if (get().profileLoaded) return;
    const profile = loadProfile();
    // 처음 온 여행자에게는 이름을 하나 지어 준다. 떠나기 전에 고칠 수 있다.
    if (!profile.nickname) profile.nickname = randomNickname();
    set({ profile, profileLoaded: true });
  },

  updateProfile: (patch) => {
    const prev = get().profile;
    // 17차: 이름은 저장할 때도 8자 규칙을 거친다(예전의 긴 이름은 줄이는 중일 때만 바뀐다).
    if (patch.nickname !== undefined) patch = { ...patch, nickname: acceptNickname(patch.nickname, prev.nickname) };
    const profile = { ...prev, ...patch };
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

  enter: (nickname, spaceId = null) => {
    const prev = get().profile;
    const profile = { ...prev, nickname: acceptNickname(nickname.trim(), prev.nickname), visits: prev.visits + 1 };
    saveProfile(profile);
    set({ profile });
    if (spaceId) get().enterSpace(spaceId);
  },

  visit: (ids) => {
    const s = get();
    if (s.phase !== "playing" || s.overlay || s.pinned) return;
    // 타고 있는 케이블카처럼 잠긴 활동 중에는 옮겨 가지 않는다.
    const held = s.interactables.find((i) => i.id === s.seatedId);
    if (held?.kind === "activity" && held.locked) return;
    const all = s.interactables.filter((i) => ids.includes(i.id) && i.enabled !== false);
    if (all.length === 0) {
      s.showToast("지금은 갈 수 없어요. 잠시 뒤에 다시 눌러 주세요.");
      return;
    }
    // 16차: 다른 여행자가 쉬고 있는 자리에는 겹쳐 앉지 않는다. 비어 있는 자리 가운데에서 고른다.
    const candidates = all.filter((i) => !takenByOther(i));
    if (candidates.length === 0) {
      s.showToast(TAKEN);
      return;
    }
    // 바닥 명상 중에 다른 곳으로 옮겨 가면, 그 자리에만 있던 명상 자리를 거둔다.
    if (s.seatedId === MEDITATE_SPOT) set({ interactables: withoutSpot(s.interactables) });
    // 여러 곳이면 지금 서 있는 곳에서 가장 가까운 자리로 간다.
    const target = candidates.reduce((best, i) => (Math.hypot(i.x - live.playerX, i.z - live.playerZ) < Math.hypot(best.x - live.playerX, best.z - live.playerZ) ? i : best));
    const spot = target.kind === "activity" ? target.anchor : target.kind === "seat" ? target.seat : target.kind === "action" || target.kind === "cairn" ? (target.stand ?? null) : null;
    // 잠시 바라보고 돌아오는 활동은, 누르기 전에 서 있던 자리와 바라보던 방향을 기억해 둔다(마치면 그리로 돌아간다).
    const far = Math.hypot((spot?.x ?? target.x) - live.playerX, (spot?.z ?? target.z) - live.playerZ) > RETURN_MIN;
    const returnTo = target.kind === "activity" && target.returnAfter && far ? { x: live.playerX, z: live.playerZ, heading: live.heading, cameraYaw: live.cameraYaw } : null;
    const warp = { x: spot?.x ?? target.x, z: spot?.z ?? target.z, heading: spot?.heading ?? live.heading };
    // 18차: 앉을 자리로는 자리가 확인된 뒤에 옮긴다. 먼저 옮기면 확인을 기다리는 동안 선 채로 침대·의자의 충돌체에 밀려
    // 자리 가장자리로 비켜나고(상대에게는 자리에서 벗어난 위치로 보인다), 자리를 놓쳐도 남의 자리 곁에 서 있게 되었다.
    const moveThere = () => {
      live.returnTo = returnTo;
      live.warp = warp;
    };
    if (target.kind === "seat") {
      occupy(target, () => {
        moveThere();
        set({ ...CLEARED, nearbyId: target.id, seatedId: target.id });
      });
    } else if (target.kind === "activity") {
      occupy(target, () => {
        moveThere();
        set({ ...CLEARED, nearbyId: target.id, seatedId: target.id, activity: target.activity });
      });
    } else {
      moveThere();
      // 사물 앞에 세울 때는 카메라도 여행자의 등 뒤로 돌려, 그 사물이 화면에 들어오게 한다(관찰소, 돌탑).
      if (spot && (target.kind === "action" || target.kind === "cairn")) live.cameraReturn = { yaw: spot.heading + Math.PI, frames: 2 };
      set({ ...CLEARED, nearbyId: target.id });
    }
    // 사물 앞에 서면 바로 그 일을 한다(예: 숲의 관찰소 앞에 서면 숲의 발견이 열린다).
    if (target.kind === "action") s.actions[target.action]?.();
  },

  enterSpace: (id) => {
    const s = get();
    if (s.phase === "playing" && s.spaceId === id) {
      set({ overlay: null, overlayArg: null, menuOpen: false });
      return;
    }
    live.returnTo = null;
    set({ ...CLEARED, spaceId: id, phase: "playing", overlay: null, overlayArg: null, menuOpen: false, environment: null });
  },

  openOverlay: (overlay, arg = null) => set({ overlay, overlayArg: arg, menuOpen: false, uiHidden: false }),
  closeOverlay: () => {
    // 아직 공간에 들어가기 전이면 장소를 고르는 첫 화면으로 돌아간다.
    set({ overlay: null, overlayArg: null });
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
    if ((target.kind === "seat" || target.kind === "activity") && takenByOther(target)) {
      s.showToast(TAKEN);
      return;
    }
    if (target.kind === "seat") {
      occupy(target, () => set({ seatedId: target.id, activity: null, sign: null }));
    } else if (target.kind === "activity") {
      occupy(target, () => set({ seatedId: target.id, activity: target.activity, sign: null }));
    } else if (target.kind === "action") {
      s.actions[target.action]?.();
    } else if (target.kind === "sign") {
      set({ sign: s.sign?.id === target.id ? null : target });
    } else if (target.kind === "cairn") {
      addCairnStone();
    }
  },

  standUp: () => {
    const s = get();
    if (!s.seatedId || s.pinned) return;
    const current = s.interactables.find((i) => i.id === s.seatedId) as ActivityInteractable | undefined;
    if (current?.kind === "activity" && current.locked) return;
    goBack();
    set({ seatedId: null, activity: null, uiHidden: false, immersive: false, interactables: withoutSpot(s.interactables) });
  },
  // 탈것에서 내리는 등 공간이 직접 끝내는 활동은 그 자리(내린 곳)에 그대로 선다.
  leaveActivity: () => {
    live.returnTo = null;
    set({ seatedId: null, activity: null, uiHidden: false, immersive: false, interactables: withoutSpot(get().interactables) });
  },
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
  setImmersive: (on) => {
    if (get().immersive !== on) set({ immersive: on });
  },
  sitHere: (pose) => {
    const s = get();
    if (s.phase !== "playing" || s.seatedId) return false;
    // 17차: 비탈이나 사물 곁이라 바닥에 앉을 수 없으면, 선 채로 두지 않고(자세와 화면이 어긋났다) 가까운 평평한 곳을 찾는다.
    // 2m 안에 없으면 앉지 않고 알려 준다. 찾으면 그 자리로 천천히 옮겨 앉는다(순간이동하지 않는다).
    const fits = live.canSitOnFloor;
    let at = { x: live.playerX, z: live.playerZ };
    if (fits && !fits(at.x, at.z, live.heading)) {
      let found: { x: number; z: number } | null = null;
      for (let r = 0.5; r <= 2.01 && !found; r += 0.5) {
        for (let k = 0; k < 12 && !found; k++) {
          const a = live.heading + (k * Math.PI) / 6;
          const x = live.playerX + Math.sin(a) * r;
          const z = live.playerZ + Math.cos(a) * r;
          if (fits(x, z, live.heading)) found = { x, z };
        }
      }
      if (!found) {
        s.showToast("여기는 바닥에 앉기 어려운 자리예요. 조금 평평한 곳에서 다시 눌러 주세요.");
        return false;
      }
      at = found;
    }
    const spot: ActivityInteractable = {
      id: MEDITATE_SPOT,
      kind: "activity",
      activity: "meditate",
      label: "명상하기",
      exitLabel: "일어나기",
      pose,
      x: at.x,
      z: at.z,
      radius: 0.1,
      anchor: { x: at.x, y: live.playerY, z: at.z, heading: live.heading },
    };
    live.returnTo = null;
    set({ interactables: [...withoutSpot(s.interactables), spot], nearbyId: MEDITATE_SPOT, seatedId: MEDITATE_SPOT, activity: "meditate", sign: null });
    return true;
  },
  setPinned: (on) => {
    if (get().pinned !== on) set({ pinned: on });
  },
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

/** 이보다 가까이에서 연 활동은 "걸어와서 시작한 것"으로 보고 자리를 되돌리지 않는다(m). */
const RETURN_MIN = 3;

/** 기억해 둔 자리가 있으면 그리로 돌아간다. 활동을 마칠 때 부른다. */
function goBack(): void {
  if (!live.returnTo) return;
  const { x, z, heading, cameraYaw } = live.returnTo;
  live.warp = { x, z, heading };
  // 여행자가 옮겨지는 프레임과 카메라가 도는 프레임의 순서가 정해져 있지 않으므로 두 프레임에 걸쳐 맞춘다.
  live.cameraReturn = { yaw: cameraYaw, frames: 2 };
  live.returnTo = null;
}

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
  /** 행동 메뉴로 자리를 옮길 때: 다음 프레임에 캐릭터를 이곳에 세운다. */
  warp: null as { x: number; z: number; heading: number } | null,
  /** 행동 메뉴로 멀리서 연 "잠시 바라보는 활동"을 마치면 돌아갈 자리(누르기 전에 서 있던 곳). 없으면 그 자리에 그대로 선다. */
  returnTo: null as { x: number; z: number; heading: number; cameraYaw: number } | null,
  /** 돌아갈 때 카메라도 누르기 전에 보던 방향으로 되돌린다. 카메라(FollowCamera)가 읽고 비운다. */
  cameraReturn: null as { yaw: number; frames: number } | null,
  /** 풍경만 찍을 때 캐릭터를 잠시 그리지 않는다. */
  hideAvatar: false,
  /**
   * 18차 후속(지시 16): 순간 담기 창이 열려 있는 동안(촬영 모드와 결과 확인). 탈것은 이 동안 여행자를 내려놓지 않는다
   * (케이블카가 도착해도 저절로 내리지 않고, E 키로도 내리지 않는다).
   */
  snapOpen: false,
  /** 순간 담기에서 여행자와 함께 찍는 동안. 케이블카 안에서는 여행자가 주인공으로 보이는 객차 안 구도로 바꾼다. */
  snapPortrait: false,
  /** 지금 공간이 보여 주는 계절(케이블카처럼 계절을 고르는 공간만 적는다). 비어 있으면 촬영한 날의 계절을 쓴다. */
  sceneSeason: null as "spring" | "summer" | "autumn" | "winter" | null,
  /** 활동 중에 잠시 바꿔 쓰는 카메라 구도(16차, 숲의 침대에서 하늘이나 나무를 바라볼 때). 없으면 활동의 구도. */
  gaze: null as CameraShot | null,
  /**
   * 17차: 활동의 구도가 없는 자리(바닥, 벤치)에서 쓰는 구도. 명상하는 동안 여행자의 앞쪽 비스듬한 곳에서 전신을 본다.
   * 기준점은 여행자가 앉은 자리와 방향이다. 비우면 원래의 추적 카메라로 돌아간다.
   */
  focus: null as CameraShot | null,
  /** 17차: 이 자리에 바닥에 앉을 수 있는지(Player가 지형과 충돌체로 알려 준다). */
  canSitOnFloor: null as ((x: number, z: number, heading: number) => boolean) | null,
  /** 활동과 상관없이 지금 손에 든 소품(순간 담기 창을 열면 카메라). */
  holding: null as "book" | "camera" | "postcard" | "pencil" | null,
  /** 17차: 도서관에서 몰입하는 동안의 소품(필기). 앉은 자리의 소품(책)보다 먼저 쓴다. */
  studyProp: null as "pencil" | null,
  /** 지금의 자세와 손에 든 것. 함께 걷는 여행자에게 알려 주는 값이다. */
  pose: "stand" as "stand" | "sit" | "lie" | "hidden" | FloorPose,
  recline: 0,
  prop: null as "book" | "camera" | "postcard" | "pencil" | null,
};

/** 돌탑 곁, 여행자의 옆쪽에 날다람쥐가 설 자리. 돌탑을 바라보고, 여행자와 돌탑 사이를 막지 않는다. */
function cairnSide(cairn: { x: number; z: number }): { x: number; z: number; lookX: number; lookZ: number } {
  let dx = live.playerX - cairn.x;
  let dz = live.playerZ - cairn.z;
  const l = Math.hypot(dx, dz);
  if (l < 0.3) {
    dx = 1;
    dz = 0;
  } else {
    dx /= l;
    dz /= l;
  }
  const turn = 1.15;
  const sx = dx * Math.cos(turn) - dz * Math.sin(turn);
  const sz = dx * Math.sin(turn) + dz * Math.cos(turn);
  return { x: cairn.x + sx * 1.35, z: cairn.z + sz * 1.35, lookX: cairn.x, lookZ: cairn.z };
}

/**
 * 16차: 여행자가 돌탑을 쓰기 시작하면(돌탑 창이 뜨면) 날다람쥐가 원래 자리에서 돌탑 곁으로 찾아와 머문다.
 * 돌을 올릴 때마다 먼 길을 오가지 않고, 곁에서 고개를 끄덕이며 말풍선으로 응원한다. 창이 사라지면(떠나면) 돌아간다.
 */
export function attendCairn(on: boolean): void {
  if (!on) {
    attendSquirrel(null);
    return;
  }
  const cairn = useGame.getState().interactables.find((i) => i.kind === "cairn");
  if (!cairn || cairn.kind !== "cairn" || !cairn.cheers) return;
  attendSquirrel(cairnSide(cairn));
  // 17차: 돌탑을 쓰기 시작하면 "돌탑 쌓기"의 대사를 한 번 건넨다(지시 8-5).
  if (cairn.welcome) cheerSquirrel(cairn.welcome);
}

/**
 * 돌탑에 돌을 하나 올린다(다가가서 E, 또는 돌탑 창의 버튼). 돌의 수는 이 기기에만 저장한다.
 * 올릴 때마다 화면 가운데에 알림을 띄우지 않는다(15차). 곁에 와 있는 날다람쥐가 작은 말풍선으로 한마디 건넨다.
 * 다 쌓였을 때만 한 번 알려 준다.
 */
export function addCairnStone(): void {
  const s = useGame.getState();
  const cairn = s.interactables.find((i) => i.kind === "cairn");
  if (s.profile.cairnStones >= CAIRN_MAX) {
    s.showToast("돌탑이 충분히 높아졌어요.");
    return;
  }
  s.updateProfile({ cairnStones: s.profile.cairnStones + 1 });
  if (!cairn || cairn.kind !== "cairn" || !cairn.cheers) return;
  // 아직 지켜보는 중이 아니면(창 없이 E로 올린 경우) 지금 돌탑을 바라보게 한다.
  if (!useSquirrel.getState().attend) attendSquirrel(cairnSide(cairn));
  // 17차: 열 개의 대사 가운데 하나. 바로 앞의 말은 다시 하지 않는다.
  cheerSquirrel(pickLine(cairn.cheers));
}

// 17차: 내가 차지한 자리는 앉은 자리를 그대로 따른다(일어나거나, 공간을 떠나거나, 자리 목록이 바뀌면 비운다).
useGame.subscribe((state, prev) => {
  if (state.seatedId === prev.seatedId) return;
  const target = state.seatedId ? state.interactables.find((i) => i.id === state.seatedId) : null;
  claimSeat(target && sharedSeat(target) ? target.id : null);
});
// 늦게 도착한 소식으로 자리를 잃으면(거의 동시에 앉았고 상대가 먼저였다) 그 자리에서 일어난다. 잠긴 활동이 아니므로 바로 일어난다.
onSeatLost((seat) => {
  const s = useGame.getState();
  if (s.seatedId !== seat) return;
  useGame.setState({ seatedId: null, activity: null, uiHidden: false, immersive: false });
  s.showToast(TAKEN_JUST_NOW);
});

// 자동 점검에서만: 여행자가 서 있는 자리를 읽어 "창을 닫아도 자리가 그대로인지"를 확인한다. 값을 바꾸는 데에는 쓰지 않는다.
if (typeof navigator !== "undefined" && navigator.webdriver) {
  (window as unknown as { __live?: typeof live }).__live = live;
  // 자동 점검이 시설의 자리(안내판, 관찰소, 벤치)를 읽을 때 쓴다.
  (window as unknown as { __game?: typeof useGame }).__game = useGame;
  // 16차: 다른 여행자의 자리(함께 걷기로 받은 값)와 날다람쥐의 상태를 점검이 읽고, 겹쳐 앉기 막기를 확인할 때 자리를 하나 넣어 본다.
  (window as unknown as { __peerSpots?: typeof peerSpots }).__peerSpots = peerSpots;
  (window as unknown as { __squirrel?: typeof useSquirrel }).__squirrel = useSquirrel;
  // 18차: 서버 없이도 "다른 여행자가 차지한 자리"를 넣어 보고 겹쳐 앉기 막기를 확인한다(연결이 없으므로 아무것도 보내지 않는다).
  (window as unknown as { __together?: typeof useTogether }).__together = useTogether;
}
