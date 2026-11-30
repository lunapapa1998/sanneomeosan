"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { create } from "zustand";
import { useFeed } from "@/features/shared/api";
import type { TravelPost } from "@/lib/travel";
import { CABLECAR_TEXT as T } from "./content";
import { MEMORY_RAIL, UPPER_Y } from "./world";

/**
 * 17차(지시 11-4): 추억이 걸리는 난간. 사진 우체통으로 건네져 관리자가 공개한 사진(기존 "사진 우체통" 게시물)을
 * 산 위 승강장의 서쪽 난간에 작은 엽서처럼 건다. 새 게시판이나 저장소를 만들지 않고, 객실 액자와 같은 목록을 쓴다.
 * 카드를 누르면 그 엽서를 크게 본다(CablecarOverlay 가 띄운다). 사진이 없으면 이름표만 걸려 있다.
 */
export const useMemoryRail = create<{ opened: TravelPost | null }>(() => ({ opened: null }));

const CARD_W = 0.34;
const CARD_H = 0.25;
const IVORY = "#F4F0E7";

/** 찍은 날로 계절 이름을 붙인다(엽서에 적힌 날짜 기준. 3~5월 봄, 6~8월 여름, 9~11월 가을, 12~2월 겨울). */
export function seasonOf(date: string | null): string {
  if (!date) return "";
  const m = Number(date.slice(5, 7));
  if (m >= 3 && m <= 5) return "봄";
  if (m >= 6 && m <= 8) return "여름";
  if (m >= 9 && m <= 11) return "가을";
  return m ? "겨울" : "";
}

function labelTexture(text: string): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 340;
  canvas.height = 56;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = IVORY;
  ctx.fillRect(0, 0, 340, 56);
  ctx.fillStyle = "#345443";
  ctx.font = `500 28px ${getComputedStyle(document.body).fontFamily || "sans-serif"}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 170, 30, 320);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function Card({ post, z }: { post: TravelPost; z: number }) {
  const photo = useMemo(() => {
    if (!post.thumbUrl) return null;
    const map = new THREE.TextureLoader().load(post.thumbUrl);
    map.colorSpace = THREE.SRGBColorSpace;
    return map;
  }, [post.thumbUrl]);
  const label = useMemo(() => labelTexture([post.nickname, seasonOf(post.visitedOn)].filter(Boolean).join(" · ")), [post.nickname, post.visitedOn]);
  useEffect(
    () => () => {
      photo?.dispose();
      label?.dispose();
    },
    [photo, label],
  );
  return (
    // 난간 안쪽 면에 붙여, 승강장 쪽(동쪽, +x)을 보게 건다.
    <group
      position={[MEMORY_RAIL.x + 0.07, UPPER_Y + MEMORY_RAIL.y, z]}
      rotation={[0, Math.PI / 2, 0]}
      onClick={(event) => {
        event.stopPropagation();
        useMemoryRail.setState({ opened: post });
      }}
    >
      <mesh position={[0, 0, -0.012]}>
        <boxGeometry args={[CARD_W + 0.04, CARD_H + 0.09, 0.012]} />
        <meshLambertMaterial color={IVORY} />
      </mesh>
      <mesh position={[0, 0.03, 0]}>
        <planeGeometry args={[CARD_W, CARD_H - 0.05]} />
        <meshBasicMaterial map={photo} color={photo ? "#ffffff" : "#D9D2C2"} toneMapped={false} />
      </mesh>
      {label && (
        <mesh position={[0, -CARD_H / 2 + 0.005, 0.001]}>
          <planeGeometry args={[CARD_W, 0.055]} />
          <meshBasicMaterial map={label} toneMapped={false} />
        </mesh>
      )}
      {/* 카드를 거는 작은 집게 */}
      <mesh position={[0, CARD_H / 2 + 0.04, 0.004]}>
        <boxGeometry args={[0.05, 0.04, 0.02]} />
        <meshLambertMaterial color="#B98A5A" />
      </mesh>
    </group>
  );
}

/** 이름표: 난간 가운데 위쪽에 작게. */
function Plaque() {
  const map = useMemo(() => labelTexture(T.memoryRail.title), []);
  useEffect(() => () => map?.dispose(), [map]);
  const mid = (MEMORY_RAIL.z0 + MEMORY_RAIL.z1) / 2;
  return (
    <mesh position={[MEMORY_RAIL.x + 0.08, UPPER_Y + 0.38, mid]} rotation={[0, Math.PI / 2, 0]}>
      <planeGeometry args={[0.9, 0.15]} />
      <meshBasicMaterial map={map} toneMapped={false} />
    </mesh>
  );
}

export function MemoryRail() {
  const list = useFeed((s) => s.lists.postcard);
  const load = useFeed((s) => s.load);
  useEffect(() => load("postcard"), [load]);
  const posts = (list ?? []).filter((p) => p.thumbUrl).slice(0, MEMORY_RAIL.count);
  const step = (MEMORY_RAIL.z1 - MEMORY_RAIL.z0) / (MEMORY_RAIL.count - 1);
  return (
    <group>
      <Plaque />
      {posts.map((post, i) => (
        <Card key={post.id} post={post} z={MEMORY_RAIL.z0 + step * i} />
      ))}
    </group>
  );
}
