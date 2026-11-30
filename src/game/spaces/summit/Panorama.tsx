"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { create } from "zustand";
import { SUMMIT_TEXT as T } from "./content";

/**
 * 전망대 망원경 = 서울 파노라마 바로보기. 3D 화면 위에 따로 뜨는 창이다. 닫으면 원래 전망대 화면 그대로다(자리와 카메라를 옮기지 않는다).
 *
 * 18차(지시 6): N서울타워의 공식 전망 콘텐츠로만 잇는다.
 * - 17차에는 기획자가 직접 찍은 서울 야경 사진(난간 너머 원경과 같은 사진)을 이 창에서 열었다. 18차 지시에 따라 망원경에서는 뗐다.
 *   그 사진은 전망대의 원경으로 그대로 남는다(summit/Backdrop.tsx).
 * - 2026-11-30에 N서울타워 공식 누리집(nseoultower.co.kr, CJ푸드빌)을 살폈으나 파노라마 사진, 360도 보기, VR 페이지는 찾지 못했다.
 *   가장 가까운 공식 콘텐츠는 "전망대" 안내 페이지(360도 파노라마 전망을 글로 소개)라, 그 페이지를 새 창으로 여는 연결만 둔다.
 * - 공식 사진을 내려받아 싣지 않는다(이용 권한을 확인하지 못함). 다른 사진, 지도 서비스(S-Map 등)로 대신하지 않는다.
 *   공식 파노라마의 정확한 주소를 기획자가 확인해 주면 OFFICIAL_VIEW_URL 한 곳만 바꾼다.
 * - 18차 후속(지시 25, 2026-12-01 다시 확인): 운영사 누리집의 한국어·영어 첫 화면과 메뉴(층안내·이용안내·교통안내·전망대·레스토랑·
 *   단체·기프트샵·Press & Media·What's New·Gallery)를 모두 살폈다. 파노라마 사진, 360도 보기, VR 둘러보기는 여전히 없다.
 *   공식 콘텐츠 가운데 서울 파노라마에 가장 가까운 것은 전망대 페이지의 "360° 파노라마" 절(글과 사진 한 장)이라 연결을 그대로 둔다.
 *   제3자 파노라마 사이트(360cities 등)는 운영처의 것이 아니라 쓰지 않는다. 지도, 기획자의 야경 사진으로 대신하지 않는다.
 */
export const OFFICIAL_VIEW_URL = "https://www.nseoultower.co.kr/visit/observatory.asp";

export const usePanorama = create<{ open: boolean }>(() => ({ open: false }));

export function openPanorama(): void {
  usePanorama.setState({ open: true });
}

export function Panorama() {
  const open = usePanorama((s) => s.open);
  const close = () => usePanorama.setState({ open: false });

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Escape") usePanorama.setState({ open: false });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div className="scrim is-soft is-fixed" onClick={close}>
      <section className="panorama is-link" role="dialog" aria-modal="true" aria-label={T.panorama.title} onClick={(e) => e.stopPropagation()}>
        <header className="panorama-head">
          <h2>{T.panorama.title}</h2>
          <button type="button" className="button-quiet is-small" onClick={close} autoFocus>
            {T.panorama.close}
          </button>
        </header>
        <p className="panorama-lead">{T.panorama.lead}</p>
        <a className="button-primary panorama-official" href={OFFICIAL_VIEW_URL} target="_blank" rel="noopener noreferrer">
          {T.panorama.open}
          <span className="visually-hidden">, 새 창</span>
        </a>
        <p className="note">{T.panorama.note}</p>
      </section>
    </div>,
    document.body,
  );
}
