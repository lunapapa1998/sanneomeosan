"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { create } from "zustand";
import { SUMMIT_TEXT as T } from "./content";
import { PHOTO } from "./world";

/**
 * 17차(지시 12-3): 전망대 망원경 = 서울 파노라마 바로보기. 3D 화면 위에 따로 뜨는 창에서 서울의 풍경 사진을 넓게 보고,
 * 확대해 이리저리 살펴본다. 닫으면 원래 전망대 화면 그대로다(자리와 카메라를 옮기지 않는다).
 * - 사진은 기획자가 직접 찍어 공개 사용에 동의한 서울 야경 한 장(난간 너머의 원경과 같은 사진)이다.
 * - 낮의 파노라마는 이용 허락을 받은 낮 사진이 아직 없어 넣지 않았다(지어내거나 다른 사진을 쓰지 않는다). 사진을 받으면 PANORAMAS 에 더한다.
 * - 실시간 영상이 아니다. 그렇게 보이지 않게 사진의 출처를 함께 적는다. 랜드마크 이름표는 사진 속 자리를 확인하지 못해 붙이지 않았다.
 */
export const usePanorama = create<{ open: boolean }>(() => ({ open: false }));

export function openPanorama(): void {
  usePanorama.setState({ open: true });
}

const PANORAMAS = [{ id: "night", label: T.panorama.night, src: PHOTO.src, alt: T.panorama.alt }] as const;
const ZOOMS = [1, 1.6, 2.4] as const;

export function Panorama() {
  const open = usePanorama((s) => s.open);
  const [zoom, setZoom] = useState<number>(1);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const close = () => usePanorama.setState({ open: false });

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  // 확대를 바꾸면 보던 곳의 가운데를 그대로 둔다.
  const changeZoom = (next: number) => {
    const el = box.current;
    if (el) {
      const cx = (el.scrollLeft + el.clientWidth / 2) / el.scrollWidth;
      const cy = (el.scrollTop + el.clientHeight / 2) / el.scrollHeight;
      setZoom(next);
      requestAnimationFrame(() => {
        el.scrollLeft = cx * el.scrollWidth - el.clientWidth / 2;
        el.scrollTop = cy * el.scrollHeight - el.clientHeight / 2;
      });
    } else setZoom(next);
  };

  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    const el = box.current;
    if (!el || e.pointerType === "touch") return; // 손가락은 브라우저의 스크롤로 움직인다.
    drag.current = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop };
    el.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const el = box.current;
    const d = drag.current;
    if (!el || !d) return;
    el.scrollLeft = d.left - (e.clientX - d.x);
    el.scrollTop = d.top - (e.clientY - d.y);
  };
  const onUp = () => {
    drag.current = null;
  };

  if (!open || typeof document === "undefined") return null;
  const photo = PANORAMAS[0];
  return createPortal(
    <div className="scrim is-soft is-fixed" onClick={close}>
      <section className="panorama" role="dialog" aria-modal="true" aria-label={T.panorama.title} onClick={(e) => e.stopPropagation()}>
        <header className="panorama-head">
          <h2>{T.panorama.title}</h2>
          <button type="button" className="button-quiet is-small" onClick={close} autoFocus>
            {T.panorama.close}
          </button>
        </header>
        <div className="choice-row panorama-tools" role="group" aria-label={T.panorama.zoomLabel}>
          <span className="panorama-when">{photo.label}</span>
          {ZOOMS.map((z) => (
            <button key={z} type="button" className="choice" aria-pressed={zoom === z} onClick={() => changeZoom(z)}>
              {z === 1 ? T.panorama.whole : `${z}배`}
            </button>
          ))}
        </div>
        <div ref={box} className="panorama-view" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          {/* 기획자가 준 사진 원본. 자르거나 보정하지 않고 크기만 바꿔 보여 준다. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo.src} alt={photo.alt} draggable={false} style={{ width: `${zoom * 100}%` }} />
        </div>
        <p className="note">{zoom > 1 ? T.panorama.panHint : T.panorama.zoomHint}</p>
        <p className="note">{T.panorama.credit}</p>
        <p className="note">{T.panorama.dayLater}</p>
      </section>
    </div>,
    document.body,
  );
}
