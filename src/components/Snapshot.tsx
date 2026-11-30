"use client";

import { useEffect, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { create } from "zustand";
import { albumError, albumOn, AlbumFailure, useAlbum } from "@/features/album/api";
import { live, useGame } from "@/game/core/store";
import { ALBUM_FILES, ALBUM_FULL, ALBUM_SPACES, seasonOf, type AlbumSpace } from "@/lib/album";
import { BRAND } from "@/lib/brand";
import { BRAND_ASSETS } from "@/lib/brandAssets";

/**
 * 순간 담기: 지금 보이는 3D 풍경을 엽서 모양의 그림으로 만든다.
 * 3D 화면만 그림으로 옮기므로 버튼 같은 화면 UI는 찍히지 않는다. 그림은 이 기기에서 만든다.
 * 바깥 그림을 쓰지 않아(로고도 같은 주소의 파일) 그림을 꺼낼 때 막히는 일이 없다.
 *
 * 18차 후속(prompts/18h_followup_integration.md 16·19·20): 찍은 뒤에는 "나의 여행 사진첩에 보관하기"와 "공유하기"를 준다.
 * 보관하기를 누를 때에만 사진(엽서 틀 없는 풍경, 긴 변 1280px)과 작은 그림을 서버의 내 사진첩으로 보낸다(나만 본다, 10장까지).
 * 기기에 저장과 공유는 누를 때에만 한다(저절로 내려받지 않는다). 우체통에 바로 넣는 버튼은 여기 두지 않는다(우체통 앞에서만).
 */
/**
 * 16차: 순간 담기는 엽서를 만드는 짧은 여행이다.
 * choose(담는 방식 고르기) → frame(전용 촬영 모드: 창을 닫지 않고 화면을 움직여 구도를 맞춤) → result(엽서 확인).
 * 촬영 모드는 지금의 여행 상태 위에 잠시 얹는 모드다. 여행자의 자리·자세·카메라를 바꾸지 않으므로, 끝내면 그대로 이어서 걷는다.
 */
type SnapPhase = "closed" | "choose" | "frame" | "result";

interface SnapState {
  phase: SnapPhase;
  /** 여행자와 함께(true) 또는 풍경만(false). */
  withAvatar: boolean;
  /** 구도 보조선을 보일지. 화면 위에만 그리고 사진에는 담기지 않는다. */
  grid: boolean;
  /** 찍어 달라는 요청. 3D 화면 안의 SnapshotTaker가 받아 처리한다. */
  request: { withAvatar: boolean; place: string } | null;
  busy: boolean;
  url: string | null;
  /** 엽서 틀을 씌운 그림(공유·기기에 저장). */
  blob: Blob | null;
  /** 사진첩에 보관할 풍경 사진과 작은 그림(틀 없음). 우체통의 엽서가 이 사진에 글을 더한다. */
  photo: Blob | null;
  thumb: Blob | null;
  error: string;
  show: () => void;
  close: () => void;
  /** 담는 방식을 고르고 촬영 모드로 들어간다. */
  frame: (withAvatar: boolean) => void;
  take: (withAvatar: boolean, place: string) => void;
  done: (shot: { blob: Blob; photo: Blob; thumb: Blob } | null) => void;
}

export const useSnap = create<SnapState>((set, get) => ({
  phase: "closed",
  withAvatar: true,
  grid: false,
  request: null,
  busy: false,
  url: null,
  blob: null,
  photo: null,
  thumb: null,
  error: "",
  show: () => set({ phase: "choose", error: "" }),
  close: () => {
    const { url } = get();
    if (url) URL.revokeObjectURL(url);
    set({ phase: "closed", url: null, blob: null, photo: null, thumb: null, request: null, busy: false });
  },
  frame: (withAvatar) => {
    const { url } = get();
    if (url) URL.revokeObjectURL(url);
    set({ phase: "frame", withAvatar, url: null, blob: null, photo: null, thumb: null, error: "" });
  },
  take: (withAvatar, place) => {
    const { url } = get();
    if (url) URL.revokeObjectURL(url);
    set({ request: { withAvatar, place }, busy: true, url: null, blob: null, photo: null, thumb: null, error: "" });
  },
  done: (shot) =>
    set(
      shot
        ? { busy: false, request: null, ...shot, url: URL.createObjectURL(shot.blob), phase: "result" }
        : { busy: false, request: null, error: "사진을 만들지 못했어요. 촬영 버튼을 다시 눌러 주세요." },
    ),
}));

/** 긴 변을 side 이하로 줄여 JPEG 로 꺼낸다(사진첩의 사진과 작은 그림). */
function scaled(shot: HTMLCanvasElement, side: number, quality: number): Promise<Blob | null> {
  const k = Math.min(1, side / Math.max(shot.width, shot.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(shot.width * k));
  canvas.height = Math.max(1, Math.round(shot.height * k));
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.resolve(null);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(shot, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
}

/** 사진첩의 사진: 긴 변 1280px(서버는 1600px까지 받는다), 작은 그림: 480px. */
const ALBUM_SIDE = Math.min(1280, ALBUM_FILES.photoSide);

async function makeShot(copy: HTMLCanvasElement, place: string): Promise<{ blob: Blob; photo: Blob; thumb: Blob } | null> {
  const [blob, photo, thumb] = await Promise.all([compose(copy, place), scaled(copy, ALBUM_SIDE, 0.86), scaled(copy, ALBUM_FILES.thumbSide, 0.8)]);
  return blob && photo && thumb ? { blob, photo, thumb } : null;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/**
 * 찍은 풍경을 아이보리 색 엽서에 올리고, 아래에 로고와 장소 이름, 촬영 날짜(2026.11.30 꼴)를 적는다(16차: 이 셋만).
 * 슬로건, 워터마크, 필터, 스티커를 더하지 않는다.
 */
async function compose(shot: HTMLCanvasElement, place: string): Promise<Blob | null> {
  const width = Math.min(1600, shot.width);
  const scale = width / shot.width;
  const margin = Math.round(width * 0.035);
  const photoW = width - margin * 2;
  const photoH = Math.round(shot.height * scale * (photoW / width));
  const footer = Math.round(width * 0.115);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = margin + photoH + footer;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#F4F0E7";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const radius = Math.round(width * 0.018);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(margin, margin, photoW, photoH, radius);
  ctx.clip();
  ctx.drawImage(shot, margin, margin, photoW, photoH);
  ctx.restore();

  const mid = margin + photoH + footer / 2;
  const logo = BRAND_ASSETS.serviceLogo ? await loadImage(BRAND_ASSETS.serviceLogo) : null;
  const round = getComputedStyle(document.documentElement).getPropertyValue("--font-round").trim() || "sans-serif";
  ctx.fillStyle = "#345443";
  ctx.textBaseline = "middle";
  if (logo) {
    const h = footer * 0.62;
    ctx.drawImage(logo, margin, mid - h / 2, (logo.width / logo.height) * h, h);
  } else {
    ctx.font = `${Math.round(footer * 0.34)}px ${round}, sans-serif`;
    ctx.fillText(BRAND.service, margin, mid);
  }
  const now = new Date();
  const date = `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, "0")}.${String(now.getDate()).padStart(2, "0")}`;
  ctx.textAlign = "right";
  ctx.font = `${Math.round(footer * 0.34)}px ${round}, sans-serif`;
  ctx.fillText(place, width - margin, mid - footer * 0.13);
  ctx.font = `${Math.round(footer * 0.19)}px sans-serif`;
  ctx.fillStyle = "#586B5F";
  ctx.fillText(date, width - margin, mid + footer * 0.22);
  return new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
}

/** 3D 화면 안에 두는 부품. 요청이 오면 한 장면을 그려 그림으로 꺼낸다. */
export function SnapshotTaker() {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const wait = useRef(0);

  useEffect(
    () => () => {
      live.hideAvatar = false;
    },
    [],
  );

  useFrame(() => {
    const { request, done } = useSnap.getState();
    if (!request) {
      wait.current = 0;
      return;
    }
    // 풍경만 담을 때는 여행자를 잠깐 그리지 않는다. 한 장면 기다렸다가 찍는다.
    live.hideAvatar = !request.withAvatar;
    if (wait.current++ < 2) return;
    wait.current = 0;
    try {
      // 그린 직후에 꺼내야 빈 화면이 나오지 않는다.
      gl.render(scene, camera);
      const copy = document.createElement("canvas");
      copy.width = gl.domElement.width;
      copy.height = gl.domElement.height;
      copy.getContext("2d")?.drawImage(gl.domElement, 0, 0);
      live.hideAvatar = false;
      useSnap.setState({ request: null });
      void makeShot(copy, request.place).then(done, () => done(null));
    } catch {
      live.hideAvatar = false;
      done(null);
    }
  });
  return null;
}

/** 지금 공간의 번호가 사진첩이 받는 공간인지. */
function albumSpace(id: string): AlbumSpace | null {
  return (ALBUM_SPACES as readonly string[]).includes(id) ? (id as AlbumSpace) : null;
}

type Keep = "idle" | "saving" | "saved" | "full" | "error";

/**
 * 18차 후속: 사진첩이 가득 찼을 때 이 창 안에서 바로 한 장을 지울 수 있게 한다.
 * 방금 찍은 사진을 잃지 않고, 지운 뒤 다시 "보관하기"를 누르면 된다. 오래된 사진을 저절로 지우지 않는다(지시 21).
 */
function MakeRoom({ onFreed }: { onFreed: () => void }) {
  const { photos, state, load, remove } = useAlbum();
  const [asking, setAsking] = useState<string | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (state === "idle") void load();
  }, [state, load]);
  return (
    <div className="snap-room">
      {state === "loading" && <p className="note">사진첩을 불러오는 중</p>}
      <ul className="snap-room-list">
        {photos.map((p) => (
          <li key={p.id}>
            {/* 서버가 잠깐만 열어 준 내 사진의 주소다. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.thumbUrl ?? p.photoUrl ?? ""} alt={`${p.place}에서 담은 사진`} />
            {asking === p.id ? (
              <span className="snap-room-ask">
                <button
                  type="button"
                  className="button-go is-small"
                  onClick={async () => {
                    setError("");
                    try {
                      await remove(p.id);
                      setAsking(null);
                      onFreed();
                    } catch (e) {
                      setError(albumError(e));
                    }
                  }}
                >
                  삭제
                </button>
                <button type="button" className="button-quiet is-small" onClick={() => setAsking(null)}>
                  두기
                </button>
              </span>
            ) : (
              <button type="button" className="button-quiet is-small" onClick={() => setAsking(p.id)} aria-label={`${p.takenOn} ${p.place} 사진 삭제하기`}>
                삭제하기
              </button>
            )}
          </li>
        ))}
      </ul>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** 순간 담기 창: 담는 방식을 고르고(choose), 촬영 모드에서 찍고(frame), 사진첩에 보관하거나 공유한다(result). */
export function SnapshotDialog({ place }: { place: string }) {
  const { phase, withAvatar, grid, busy, url, blob, photo, thumb, error, close, frame, take } = useSnap();
  const ref = useRef<HTMLDivElement>(null);
  const shutter = useRef<HTMLButtonElement>(null);
  const setImmersive = useGame((s) => s.setImmersive);
  const spaceId = useGame((s) => s.spaceId);
  const openOverlay = useGame((s) => s.openOverlay);
  const [keeping, setKeeping] = useState<{ url: string | null; keep: Keep; error: string; kept: number }>({ url: null, keep: "idle", error: "", kept: 0 });
  // 보관 상태는 찍은 그림 한 장에 묶인다. 다시 찍으면(url 이 바뀌면) 처음 상태로 본다.
  const current = keeping.url === url ? keeping : { url, keep: "idle" as Keep, error: "", kept: 0 };
  const { keep, error: keepError, kept } = current;
  const setKeep = (next: Keep, extra: { error?: string; kept?: number } = {}) => setKeeping({ url, keep: next, error: extra.error ?? "", kept: extra.kept ?? 0 });

  useEffect(() => {
    if (phase === "choose" || phase === "result") ref.current?.focus();
    if (phase === "frame") shutter.current?.focus();
    // 촬영 모드에서는 위아래 메뉴와 안내, 날다람쥐의 대화를 잠시 거둔다. 풍경만 담을 때는 구도를 맞추는 동안에도 여행자를 감춘다.
    setImmersive(phase === "frame");
    live.hideAvatar = phase === "frame" && !withAvatar;
    // 여행자와 함께 담는 동안 여행자가 카메라를 든다.
    live.holding = phase === "frame" && withAvatar ? "camera" : null;
    // 18차 후속(지시 16): 창이 열린 동안 탈것이 여행자를 내려놓지 않고, 케이블카 안에서는 여행자가 보이는 구도로 찍는다.
    live.snapOpen = phase !== "closed";
    live.snapPortrait = (phase === "frame" || phase === "result") && withAvatar;
  }, [phase, withAvatar, setImmersive]);
  // 순간 담기를 끝내면(닫기·취소) 여행 상태를 그대로 되돌린다.
  useEffect(
    () => () => {
      live.hideAvatar = false;
      live.holding = null;
      live.snapOpen = false;
      live.snapPortrait = false;
      useGame.getState().setImmersive(false);
    },
    [],
  );
  // Esc: 촬영 모드에서는 취소, 창에서는 닫기.
  useEffect(() => {
    if (phase === "closed") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== "Escape") return;
      e.stopPropagation();
      close();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [phase, close]);

  if (phase === "closed") return null;

  if (phase === "frame") {
    // 전용 촬영 모드: 화면을 끌거나(PC는 마우스, 휴대전화는 손가락) 걸어서 구도를 맞추고 촬영 버튼을 누른다.
    // 보조선과 버튼은 3D 화면 바깥의 화면 UI라 사진에는 담기지 않는다(3D 장면만 그림으로 옮긴다).
    return (
      <div className="snap-frame" role="region" aria-label="순간 담기 촬영">
        {grid && (
          <div className="snap-grid" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
          </div>
        )}
        <div className="snap-frame-top">
          <button type="button" className="snap-chip" aria-pressed={grid} onClick={() => useSnap.setState({ grid: !grid })}>
            구도 보조선
          </button>
          <p className="snap-frame-hint">화면을 움직여 구도를 맞춰보세요.</p>
          <button type="button" className="snap-chip" onClick={close}>
            취소
          </button>
        </div>
        <div className="snap-frame-bottom">
          <span className="snap-frame-mode">{withAvatar ? "여행자와 함께" : "풍경만 담기"}</span>
          <button ref={shutter} type="button" className="snap-shutter" disabled={busy} onClick={() => take(withAvatar, place)}>
            <span className="visually-hidden">촬영하기</span>
          </button>
          <div role="status" aria-live="polite" className="snap-frame-status">
            {busy && <span>담는 중</span>}
            {error && <span>{error}</span>}
          </div>
        </div>
      </div>
    );
  }

  const fileName = `산넘어산-${place.replace(/\s/g, "")}.jpg`;
  const file = blob ? new File([blob], fileName, { type: "image/jpeg" }) : null;
  // 공유를 지원하지 않는 기기에서는 공유 버튼을 감춘다(사진 저장은 따로 누를 수 있다).
  const canShare = !!file && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });
  const share = async () => {
    if (!file) return;
    try {
      await navigator.share({ files: [file], title: BRAND.service, text: `${place}, ${BRAND.service}` });
    } catch {
      // 공유 창을 닫았거나 지원하지 않는 경우: 사진 저장을 쓰면 된다.
    }
  };
  const space = albumSpace(spaceId);
  const canKeep = albumOn() && !!space && !!photo && !!thumb;
  const save = async () => {
    if (!space || !photo || !thumb) return;
    setKeep("saving");
    try {
      await useAlbum.getState().save({ photo, thumb, space, place, season: live.sceneSeason ?? seasonOf(new Date()) });
      // 방금 넣은 것까지 센 수를 알려 준다(목록을 아직 읽지 않았으면 다시 읽는다).
      const album = useAlbum.getState();
      if (album.state !== "ready") await album.load();
      setKeep("saved", { kept: useAlbum.getState().photos.length });
    } catch (e) {
      if (e instanceof AlbumFailure && e.code === "album_full") {
        setKeep("full");
        void useAlbum.getState().load();
      } else {
        setKeep("error", { error: albumError(e) });
      }
    }
  };
  const openAlbum = () => {
    close();
    openOverlay("album");
  };

  return (
    <div className="scrim is-clear" onClick={close}>
      <div ref={ref} className="snap-panel" role="dialog" aria-modal="true" aria-label="순간 담기" tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <div className="move-head">
          <h2>순간 담기</h2>
          <button type="button" className="button-quiet is-small" onClick={close}>
            닫기
          </button>
        </div>
        {phase === "result" && url ? (
          <>
            {/* 방금 이 기기에서 만든 엽서다. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="snap-preview" src={url} alt={`${place}에서 담은 풍경`} />
            <div className="flow-actions snap-keep">
              {canKeep && keep !== "saved" && (
                <button type="button" className="button-go is-small" onClick={save} disabled={keep === "saving" || keep === "full"}>
                  {keep === "saving" ? "보관하는 중" : "나의 여행 사진첩에 보관하기"}
                </button>
              )}
              {keep === "saved" && (
                <button type="button" className="button-go is-small" onClick={openAlbum}>
                  사진첩 보기
                </button>
              )}
              {canShare && (
                <button type="button" className="button-share" onClick={share}>
                  공유하기
                </button>
              )}
            </div>
            <div role="status" aria-live="polite">
              {keep === "saved" && (
                <p className="notice">
                  나의 여행 사진첩에 보관했어요. ({kept}/{useAlbum.getState().limit})
                </p>
              )}
              {keep === "full" && (
                <div className="notice snap-full">
                  {ALBUM_FULL.map((line) => (
                    <p key={line}>{line}</p>
                  ))}
                </div>
              )}
              {keep === "error" && (
                <p className="error" role="alert">
                  {keepError}
                </p>
              )}
            </div>
            {keep === "full" && <MakeRoom onFreed={() => setKeep("idle")} />}
            <div className="snap-more">
              <button type="button" className="button-quiet is-small" onClick={() => frame(withAvatar)}>
                다시 담기
              </button>
              {/* 16차 확정 문구 "사진 저장": 누를 때에만 이 기기에 내려받는다(사진첩 보관과 따로, 18h 19). */}
              <a className="link-button" href={url} download={fileName}>
                사진 저장
              </a>
            </div>
            <p className="note">
              {canKeep
                ? "보관한 사진은 나만 볼 수 있어요. 우체통 앞에서 엽서로 넣은 사진만 다른 여행자에게 보여요."
                : "지금은 사진첩을 쓸 수 없어요. 사진은 공유하기나 사진 저장으로 간직해 주세요."}
            </p>
          </>
        ) : (
          <>
            <p className="snap-copy">오늘의 남산을 한 장의 엽서로.</p>
            <p>간직하고 싶은 순간을 담아보세요.</p>
            <div className="snap-modes">
              <button type="button" className="snap-mode" onClick={() => frame(true)}>
                <span className="snap-mode-name">여행자와 함께</span>
              </button>
              <button type="button" className="snap-mode" onClick={() => frame(false)}>
                <span className="snap-mode-name">풍경만 담기</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
