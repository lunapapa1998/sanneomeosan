"use client";

import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { create } from "zustand";
import { live } from "@/game/core/store";
import { BRAND } from "@/lib/brand";
import { BRAND_ASSETS } from "@/lib/brandAssets";

/**
 * 순간 담기: 지금 보이는 3D 풍경을 엽서 모양의 그림으로 만든다.
 * 3D 화면만 그림으로 옮기므로 버튼 같은 화면 UI는 찍히지 않는다. 서버로 보내지 않고 이 기기에서만 만든다.
 * 바깥 그림을 쓰지 않아(로고도 같은 주소의 파일) 그림을 꺼낼 때 막히는 일이 없다.
 */
interface SnapState {
  open: boolean;
  /** 찍어 달라는 요청. 3D 화면 안의 SnapshotTaker가 받아 처리한다. */
  request: { withAvatar: boolean; place: string } | null;
  busy: boolean;
  url: string | null;
  blob: Blob | null;
  error: string;
  show: () => void;
  close: () => void;
  take: (withAvatar: boolean, place: string) => void;
  done: (blob: Blob | null) => void;
}

export const useSnap = create<SnapState>((set, get) => ({
  open: false,
  request: null,
  busy: false,
  url: null,
  blob: null,
  error: "",
  show: () => set({ open: true, error: "" }),
  close: () => {
    const { url } = get();
    if (url) URL.revokeObjectURL(url);
    set({ open: false, url: null, blob: null, request: null, busy: false });
  },
  take: (withAvatar, place) => {
    const { url } = get();
    if (url) URL.revokeObjectURL(url);
    set({ request: { withAvatar, place }, busy: true, url: null, blob: null, error: "" });
  },
  done: (blob) =>
    set(blob ? { busy: false, request: null, blob, url: URL.createObjectURL(blob) } : { busy: false, request: null, error: "그림을 만들지 못했습니다. 다시 눌러 주세요." }),
}));

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** 찍은 풍경을 아이보리 색 엽서에 올리고, 아래에 로고와 장소 이름, 날짜를 적는다. */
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
      void compose(copy, request.place).then(done, () => done(null));
    } catch {
      live.hideAvatar = false;
      done(null);
    }
  });
  return null;
}

/** 순간 담기 창: 담는 방법을 고르고, 만든 그림을 저장하거나 공유한다. */
export function SnapshotDialog({ place }: { place: string }) {
  const { open, busy, url, blob, error, close, take } = useSnap();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) ref.current?.focus();
    // 창을 열어 둔 동안 여행자가 카메라를 든다. "여행자와 함께 담기"에는 그 모습이 담긴다.
    live.holding = open ? "camera" : null;
    return () => {
      live.holding = null;
    };
  }, [open]);
  if (!open) return null;

  const fileName = `산넘어산-${place.replace(/\s/g, "")}.jpg`;
  const file = blob ? new File([blob], fileName, { type: "image/jpeg" }) : null;
  const canShare = !!file && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });
  const share = async () => {
    if (!file) return;
    try {
      await navigator.share({ files: [file], title: BRAND.service, text: `${place}, ${BRAND.service}` });
    } catch {
      // 공유 창을 닫았거나 지원하지 않는 경우: 아래의 저장 버튼을 쓰면 된다.
    }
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
        {url ? (
          <>
            {/* 방금 이 기기에서 만든 그림이다. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="snap-preview" src={url} alt={`${place}에서 담은 풍경`} />
            <div className="flow-actions">
              <a className="button-go is-small" href={url} download={fileName}>
                이미지 저장
              </a>
              {canShare && (
                <button type="button" className="button-share" onClick={share}>
                  공유하기
                </button>
              )}
              <button type="button" className="button-quiet" onClick={() => useSnap.setState({ url: null, blob: null })}>
                다시 담기
              </button>
            </div>
            <p className="note">그림은 이 기기에서만 만들어지며 서버에 저장되지 않습니다.</p>
          </>
        ) : (
          <>
            <p>지금 보이는 풍경을 엽서 한 장으로 담습니다. 창을 닫고 화면을 끌어 구도를 맞춘 뒤 다시 눌러도 됩니다.</p>
            <div className="flow-actions">
              <button type="button" className="button-go is-small" disabled={busy} onClick={() => take(true, place)}>
                여행자와 함께 담기
              </button>
              <button type="button" className="button-quiet" disabled={busy} onClick={() => take(false, place)}>
                풍경만 담기
              </button>
            </div>
            <div role="status" aria-live="polite">
              {busy && <p className="note">담는 중입니다.</p>}
              {error && <p className="notice">{error}</p>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
