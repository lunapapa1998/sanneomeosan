import { create } from "zustand";
import { live } from "@/game/core/store";

/**
 * 18차 후속: 우체통에 엽서를 넣는 순간. 화면 창을 닫은 뒤, 여행자가 엽서를 손에 들었다가 우체통의 틈으로 넣는 짧은 장면을 보인다.
 * 3D 우체통(features/shared/props3d.tsx 의 Postbox)이 dropAt 을 보고 엽서가 틈으로 들어가는 움직임을 그린다.
 */
interface PostboxState {
  /** 엽서가 손을 떠난 시각(performance.now). 비어 있으면 아무것도 그리지 않는다. */
  dropAt: number | null;
  /** 다시 연 우체통 화면의 첫 안내. 한 번 보여 주고 비운다. */
  notice: string;
  /** 지금 공간에 놓인 우체통의 자리와 방향(3D 우체통이 알려 준다). 엽서를 넣는 장면의 자리와 구도에 쓴다. */
  spot: { x: number; z: number; heading: number } | null;
  drop: () => void;
  setNotice: (text: string) => void;
}

export const usePostbox = create<PostboxState>((set) => ({
  dropAt: null,
  notice: "",
  spot: null,
  drop: () => set({ dropAt: typeof performance !== "undefined" ? performance.now() : Date.now() }),
  setNotice: (text) => set({ notice: text }),
}));

/** 엽서가 손에서 틈까지 날아가 들어가는 시간(밀리초). 3D 우체통과 화면이 같은 값을 쓴다. */
export const DROP_MS = 1100;
/** 엽서를 손에 들고 우체통 앞에 서 있는 시간(밀리초). */
export const HOLD_MS = 700;

/**
 * 엽서를 넣은 뒤의 장면: 우체통 창을 닫고 → 여행자가 엽서를 손에 든 채 잠깐 서 있다가 → 엽서가 틈으로 들어가고 →
 * 등록되었다는 안내와 함께 우체통의 공개 전시(걸린 엽서 둘러보기)를 다시 연다. 난간과 객실 액자의 목록도 새로 읽는다.
 */
export function playPostDrop(deps: { close: () => void; reopen: () => void; hold: (on: boolean) => void; toast: (text: string) => void; refresh: () => void }): void {
  deps.close();
  // 여행자가 우체통 바로 앞(0.95m)에 서서 우체통을 보고, 카메라는 옆에서 여행자와 우체통을 함께 담는다(약 2초).
  // 예전 구도(여행자 뒤)에서는 여행자의 머리가 우체통의 틈을 가렸다.
  const spot = usePostbox.getState().spot;
  if (spot) {
    const fx = Math.sin(spot.heading);
    const fz = Math.cos(spot.heading);
    live.warp = { x: spot.x + fx * 0.95, z: spot.z + fz * 0.95, heading: spot.heading + Math.PI };
    const vx = Math.cos(spot.heading) * 0.9 + fx * 0.45;
    const vz = -Math.sin(spot.heading) * 0.9 + fz * 0.45;
    live.cameraReturn = { yaw: Math.atan2(vx, vz), frames: Math.round((HOLD_MS + DROP_MS + 250) / 16) };
  }
  deps.hold(true);
  window.setTimeout(() => {
    deps.hold(false);
    usePostbox.getState().drop();
    window.setTimeout(() => {
      deps.toast("엽서를 우체통에 넣었어요.");
      usePostbox.getState().setNotice("엽서가 우체통에 들어갔어요. 이제 다른 여행자들도 볼 수 있어요.");
      deps.refresh();
      deps.reopen();
    }, DROP_MS + 250);
  }, HOLD_MS);
}
