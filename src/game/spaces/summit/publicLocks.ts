"use client";

import { useEffect, useMemo } from "react";
import { create } from "zustand";
import { useFeed } from "@/features/shared/api";
import { useGame } from "@/game/core/store";
import { sharedContentOn, type TravelPost } from "@/lib/travel";
import { PUBLIC_LOCK_MAX } from "./world";

/**
 * 난간에 거는 공개 자물쇠(우리가 남긴 마음).
 * 새로 모으거나 따로 저장하지 않는다. 공개 목록 화면이 쓰는 것과 같은 서버 목록을 그대로 읽어,
 * 관리자가 승인해 지금 공개 중인 것만 건다. 공개가 멈추거나 지워진 것은 다음에 읽을 때 난간에서도 사라진다.
 * 서버에 닿지 못하면 아무것도 걸지 않는다(없는 자물쇠를 지어내지 않는다).
 */

/** 목록에서 고른 자물쇠. 난간에서 그 자물쇠를 크게 보여 준다. */
export const useLockFocus = create<{ id: string | null; focus: (id: string | null) => void }>((set) => ({
  id: null,
  focus: (id) => set({ id }),
}));

const NONE: TravelPost[] = [];

/** 공개된 것인지. 서버 목록에는 내가 건넨 것 가운데 아직 검수 중이거나 공개하지 않은 것도 함께 온다(나에게만). */
function isPublic(post: TravelPost): boolean {
  return post.status === undefined || post.status === "approved";
}

/**
 * 난간에 걸 자물쇠. 공개된 것만, 가장 최근 것 PUBLIC_LOCK_MAX 개를 먼저 남긴 것이 하트에 가깝게 오도록 오래된 순서로 돌려준다.
 * 17차(지시 12-5): 예전에는 내가 건넨 검수 대기 중인 자물쇠도 공개된 것처럼 난간에 걸렸다. 이제 걸지 않는다.
 */
export function usePublicLocks(): TravelPost[] {
  const list = useFeed((s) => s.lists.lock);
  return useMemo(() => {
    const open = sharedContentOn() && list ? list.filter(isPublic) : NONE;
    return open.length > 0 ? open.slice(0, PUBLIC_LOCK_MAX).reverse() : NONE;
  }, [list]);
}

/** 17차(지시 12-5): 내가 건넨 자물쇠 가운데 아직 공개되지 않은 것(검수 대기, 공개하지 않음). "없음" 대신 이것을 보여 준다. */
export function useMyWaitingLocks(): TravelPost[] {
  const list = useFeed((s) => s.lists.lock);
  return useMemo(() => (sharedContentOn() && list ? list.filter((p) => p.mine && !isPublic(p)) : NONE), [list]);
}

/** 전망대에 있는 동안 공개 목록을 읽어 둔다: 들어설 때, 공개 목록 화면을 닫았을 때, 그리고 2분마다. */
export function usePublicLockFeed(): void {
  const load = useFeed((s) => s.load);
  const overlay = useGame((s) => s.overlay);
  useEffect(() => {
    if (!sharedContentOn() || overlay === "shared") return;
    load("lock");
    const timer = window.setInterval(() => load("lock"), 120_000);
    return () => window.clearInterval(timer);
  }, [load, overlay]);
}
