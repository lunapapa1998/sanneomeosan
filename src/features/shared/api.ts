/**
 * 공동 콘텐츠를 서버와 주고받는다. 브라우저는 표와 저장소에 직접 닿지 않고, 우리 서버 경로만 부른다.
 */

import { useCallback, useEffect, useState } from "react";
import { create } from "zustand";
import { apiPath, ensureSession, getSupabase, MOCK_TOKEN, serverAvailable, serverMode } from "@/lib/supabase";
import type { SharedKind, TravelPost } from "@/lib/travel";

export class TravelFailure extends Error {
  constructor(public code: string) {
    super(code);
  }
}

/** 이미 받은 익명 번호가 있으면 그 증표를 꺼낸다. create 가 true 면 없을 때 새로 받는다(무언가를 건넬 때). */
async function token(create: boolean): Promise<string | null> {
  if (!serverAvailable()) return null;
  // 모의 방식(18차): 서버에 연결하지 않으므로 익명 번호를 받지 않는다. 도구가 끼워 주는 응답만 받는다.
  if (serverMode() === "mock") return MOCK_TOKEN;
  if (create) return (await ensureSession())?.accessToken ?? null;
  try {
    const current = await getSupabase()?.auth.getSession();
    return current?.data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

async function call<T>(path: string, init: RequestInit, auth: "optional" | "required"): Promise<T> {
  if (!serverAvailable()) throw new TravelFailure("offline");
  const bearer = await token(auth === "required");
  if (auth === "required" && !bearer) throw new TravelFailure("offline");
  let response: Response;
  try {
    response = await fetch(apiPath(path), { ...init, headers: { ...(init.headers ?? {}), ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}) }, cache: "no-store" });
  } catch {
    throw new TravelFailure("offline");
  }
  const body = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok || !body) throw new TravelFailure(body?.error ?? "server");
  return body;
}

export async function fetchPosts(kind: SharedKind): Promise<TravelPost[]> {
  return (await call<{ posts: TravelPost[] }>(`/api/travel/posts?kind=${kind}`, { method: "GET" }, "optional")).posts;
}

export async function sendPost(form: FormData): Promise<TravelPost> {
  return (await call<{ post: TravelPost }>("/api/travel/posts", { method: "POST", body: form }, "required")).post;
}

export async function removePost(id: string): Promise<void> {
  await call(`/api/travel/posts/${id}`, { method: "DELETE" }, "required");
}

export async function reportPost(id: string, reason: string): Promise<void> {
  await call(`/api/travel/posts/${id}/report`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason }) }, "required");
}

export type FeedState = "loading" | "ready" | "offline";

/**
 * 한 종류의 공동 콘텐츠를 읽어 온다. 서버에 닿지 못하면 offline 이 되고, 화면은 그 사실을 그대로 알린다
 * (비어 있는 것처럼 꾸미지 않는다).
 */
export function useTravelPosts(kind: SharedKind, enabled = true) {
  const [state, setState] = useState<FeedState>("loading");
  const [posts, setPosts] = useState<TravelPost[]>([]);
  const [turn, setTurn] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    fetchPosts(kind).then(
      (list) => {
        if (!alive) return;
        setPosts(list);
        setState("ready");
      },
      () => {
        if (alive) setState("offline");
      },
    );
    return () => {
      alive = false;
    };
  }, [kind, enabled, turn]);

  const reload = useCallback(() => setTurn((n) => n + 1), []);
  return { state, posts, setPosts, reload };
}

/**
 * 3D 공간 안의 사물(객실의 액자, 숲의 침대)이 함께 보는 목록. 공간에 들어설 때 한 번 읽어 둔다.
 * 읽지 못했으면 비워 둔다. 없는 것을 있는 것처럼 채우지 않는다.
 */
export const useFeed = create<{ lists: Partial<Record<SharedKind, TravelPost[]>>; load: (kind: SharedKind) => void }>((set, get) => ({
  lists: {},
  load: (kind) => {
    fetchPosts(kind).then(
      (posts) => set({ lists: { ...get().lists, [kind]: posts.filter((p) => !p.status || p.status === "approved") } }),
      () => set({ lists: { ...get().lists, [kind]: [] } }),
    );
  },
}));
