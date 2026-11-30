import { create } from "zustand";

/**
 * 자유 명상의 화면 상태(16차). 명상하기는 숲의 침대에서 떼어 내, 지금 선 자리에서 연다.
 * setup: 설정창이 열려 있음. ended: 명상을 마쳐 마무리 인사가 떠 있음. staying: 마친 뒤 "더 머물기"를 골라 그 자리에 머무는 중.
 * seat: 명상을 시작한 자리(17차). 이 자리가 사라지면 명상도 함께 정리한다.
 */
export const useMeditate = create<{ setup: boolean; ended: boolean; staying: boolean; seat: string | null }>(() => ({ setup: false, ended: false, staying: false, seat: null }));

/** 아래 메뉴의 "명상하기": 자리를 옮기지 않고 설정창만 연다. */
export function openMeditation(): void {
  useMeditate.setState({ setup: true, ended: false, staying: false, seat: null });
}

/**
 * 숲의 침대에서 고른 휴식 방식(16차). 고르면 몰입 상태가 되어 화면이 다른 자리에 다시 그려지므로,
 * 창 안이 아니라 여기에 둔다(다시 그려져도 고른 방식이 이어진다).
 */
export type BedMode = "menu" | "sky" | "trees" | "eyes" | "gallery";
export const useBedRest = create<{ mode: BedMode }>(() => ({ mode: "menu" }));
