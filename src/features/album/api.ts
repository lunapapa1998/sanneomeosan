/**
 * 18차 후속: 나의 여행 사진첩과 새 엽서를 서버와 주고받는다. 브라우저는 표와 저장소에 닿지 않고 우리 서버 경로만 부른다.
 */

import { create } from "zustand";
import { apiPath, ensureSession, getSupabase, MOCK_TOKEN, serverAvailable, serverMode } from "@/lib/supabase";
import { ALBUM_ERRORS, ALBUM_LIMIT, type AlbumPhoto, type AlbumSpace, type Season } from "@/lib/album";
import { sharedContentOn } from "@/lib/travel";

export class AlbumFailure extends Error {
  constructor(public code: string) {
    super(code);
  }
}

/** 사진첩을 쓸 수 있는 환경인지(서버 연결과 공동 콘텐츠가 열려 있을 때). */
export function albumOn(): boolean {
  return sharedContentOn() && serverAvailable();
}

export function albumError(error: unknown): string {
  const code = error instanceof AlbumFailure ? error.code : "server";
  return ALBUM_ERRORS[code] ?? ALBUM_ERRORS.server;
}

async function bearer(): Promise<string | null> {
  if (!serverAvailable()) return null;
  if (serverMode() === "mock") return MOCK_TOKEN;
  // 사진첩은 본인 확인이 꼭 필요하다(내 사진만 읽고 넣는다). 익명 번호가 없으면 새로 받는다.
  const session = await ensureSession();
  if (session?.accessToken) return session.accessToken;
  try {
    return (await getSupabase()?.auth.getSession())?.data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

async function call<T>(path: string, init: RequestInit): Promise<T> {
  if (!albumOn()) throw new AlbumFailure("album_unavailable");
  const token = await bearer();
  if (!token) throw new AlbumFailure("offline");
  let response: Response;
  try {
    response = await fetch(apiPath(path), { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}` }, cache: "no-store" });
  } catch {
    throw new AlbumFailure("offline");
  }
  const body = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok || !body) throw new AlbumFailure(body?.error ?? "server");
  return body;
}

const json = (data: unknown): RequestInit => ({ headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });

export interface AlbumShot {
  photo: Blob;
  thumb: Blob;
  space: AlbumSpace;
  place: string;
  season: Season;
}

type AlbumState = {
  state: "idle" | "loading" | "ready" | "error";
  error: string;
  photos: AlbumPhoto[];
  limit: number;
  load: () => Promise<void>;
  save: (shot: AlbumShot) => Promise<AlbumPhoto>;
  remove: (id: string) => Promise<void>;
  post: (id: string, message: string, nickname: string) => Promise<AlbumPhoto>;
  unpost: (id: string) => Promise<AlbumPhoto>;
};

/** 사진첩 목록. 순간 담기·사진첩 화면·우체통이 같은 목록을 본다. */
export const useAlbum = create<AlbumState>((set, get) => ({
  state: "idle",
  error: "",
  photos: [],
  limit: ALBUM_LIMIT,
  load: async () => {
    set({ state: "loading", error: "" });
    try {
      const body = await call<{ photos: AlbumPhoto[]; limit: number }>("/api/travel/album", { method: "GET" });
      set({ state: "ready", photos: body.photos, limit: body.limit });
    } catch (error) {
      set({ state: "error", error: albumError(error) });
    }
  },
  save: async (shot) => {
    const form = new FormData();
    form.set("photo", new File([shot.photo], "photo.jpg", { type: "image/jpeg" }));
    form.set("thumb", new File([shot.thumb], "thumb.jpg", { type: "image/jpeg" }));
    form.set("space", shot.space);
    form.set("place", shot.place);
    form.set("season", shot.season);
    const { photo } = await call<{ photo: AlbumPhoto }>("/api/travel/album", { method: "POST", body: form });
    set({ photos: [photo, ...get().photos.filter((p) => p.id !== photo.id)] });
    return photo;
  },
  remove: async (id) => {
    await call(`/api/travel/album/${id}`, { method: "DELETE" });
    set({ photos: get().photos.filter((p) => p.id !== id) });
  },
  post: async (id, message, nickname) => {
    const { photo } = await call<{ photo: AlbumPhoto }>(`/api/travel/album/${id}/post`, { method: "POST", ...json({ message, nickname }) });
    set({ photos: get().photos.map((p) => (p.id === id ? photo : p)) });
    return photo;
  },
  unpost: async (id) => {
    const { photo } = await call<{ photo: AlbumPhoto }>(`/api/travel/album/${id}/post`, { method: "DELETE" });
    set({ photos: get().photos.map((p) => (p.id === id ? photo : p)) });
    return photo;
  },
}));

/** 공개 전시의 새 엽서를 신고한다(예전 엽서의 신고 경로와 따로). */
export async function reportCard(id: string, reason: string): Promise<void> {
  await call(`/api/travel/album/${id}/report`, { method: "POST", ...json({ reason }) });
}

/** 공개 전시에서 내 새 엽서의 공개를 취소한다(사진은 사진첩에 남는다). */
export async function unpostCard(id: string): Promise<void> {
  await useAlbum.getState().unpost(id);
}
