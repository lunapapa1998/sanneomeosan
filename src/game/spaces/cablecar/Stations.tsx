"use client";

import { useEffect, useMemo, type RefObject } from "react";
import * as THREE from "three";
import { useSeasonPaint } from "./build";
import { buildStationAssets } from "./station/assemble";
import { HANG, LOWER_Y, UPPER_Y, WHEEL_Z, type CablecarWorld, type Placed } from "./world";

/**
 * 두 승강장과 그 사이의 줄·철탑.
 * - 아래 승강장: 건물 옥상의 탑승장. 뒤쪽에 매표소처럼 생긴 작은 집(대합실)이 있다.
 * - 위 승강장: 비탈 위로 내민 전망 데크. 벤치와 망원경, 사진 우체통 자리가 있다.
 * 18차 디자인 보완: 모양은 station/ 폴더에 있다(바닥과 난간 platform, 큰 바퀴와 문형 구조 gantry, 건물 buildings,
 * 가로등·망원경·벤치·안내판 furniture, 철탑 pylon, 줄 rope). 꼭짓점 색을 칠한 조각들을 "카메라 가까이에서 비치는 거리"별로
 * 모아 메시 몇 개로 그린다(station/assemble.ts). 간판과 안내판의 글씨(BoardFace)는 여기에 그대로 있다.
 */

type BoardKind = "station" | "lower" | "upper";

function drawBoard(texture: THREE.CanvasTexture, kind: BoardKind, display: string, body: string): void {
  const canvas = texture.image as HTMLCanvasElement;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  if (kind === "station") {
    ctx.fillStyle = "#2F4A3E";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#F7F0DC";
    ctx.textAlign = "center";
    ctx.font = `700 118px ${display}`;
    ctx.fillText("남산케이블카", w / 2, 142);
    texture.needsUpdate = true;
    return;
  }
  ctx.fillStyle = "#F2ECD6";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#C9BD98";
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, w - 28, h - 28);
  ctx.fillStyle = "#24382E";
  if (kind === "lower") {
    ctx.font = `700 80px ${display}`;
    ctx.fillText("타는 곳", 48, 122);
    ctx.fillStyle = "#4E6A58";
    ctx.font = `400 29px ${body}`;
    ctx.fillText("문 앞에 서면 탈 수 있어요", 52, 172);
    // 산을 오르는 줄과 객차를 선 몇 개로.
    ctx.strokeStyle = "#3F6B4F";
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(70, 350);
    ctx.quadraticCurveTo(330, 318, 570, 214);
    ctx.stroke();
    ctx.fillStyle = "#C8452F";
    ctx.fillRect(238, 322, 66, 44);
    ctx.strokeStyle = "#24382E";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(271, 322);
    ctx.lineTo(271, 296);
    ctx.stroke();
    ctx.fillStyle = "#EBC56A";
    for (const [x, y] of [
      [70, 350],
      [570, 214],
    ]) {
      ctx.beginPath();
      ctx.arc(x, y, 13, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.font = `700 62px ${display}`;
    ctx.fillText("계절을 건너는 길", 48, 116);
    ctx.fillStyle = "#4E6A58";
    ctx.font = `400 29px ${body}`;
    ctx.fillText("같은 노을, 네 개의 남산", 52, 166);
    const seasons: [string, string][] = [
      ["봄", "#F1B5C6"],
      ["여름", "#4E8F52"],
      ["가을", "#D9772E"],
      ["겨울", "#C9D6E8"],
    ];
    seasons.forEach(([label, fill], i) => {
      const x = 110 + i * 140;
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(x, 262, 40, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#24382E";
      ctx.textAlign = "center";
      ctx.font = `400 30px ${body}`;
      ctx.fillText(label, x, 350);
    });
  }
  texture.needsUpdate = true;
}

/** 간판과 안내판의 글씨. 글꼴 파일을 따로 싣지 않고 화면에 이미 불러온 글꼴로 그린다. */
function useBoardTexture(kind: BoardKind): THREE.CanvasTexture | null {
  const texture = useMemo(() => {
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.width = kind === "station" ? 1024 : 640;
    canvas.height = kind === "station" ? 200 : 400;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }, [kind]);

  useEffect(() => {
    if (!texture) return;
    const styles = getComputedStyle(document.documentElement);
    const display = styles.getPropertyValue("--font-round").trim() || "sans-serif";
    const body = styles.getPropertyValue("--font-sans-kr").trim() || "sans-serif";
    let cancelled = false;
    drawBoard(texture, kind, display, body);
    // 글꼴이 늦게 도착하면 한 번 더 그린다.
    document.fonts
      .load(`700 80px ${display}`, "남산케이블카 타는 곳 계절을 건너는 길")
      .then(() => document.fonts.load(`400 29px ${body}`, "문 앞에 서면 탈 수 있어요 봄 여름 가을 겨울"))
      .then(() => {
        if (!cancelled) drawBoard(texture, kind, display, body);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [texture, kind]);

  useEffect(() => () => texture?.dispose(), [texture]);
  return texture;
}

function BoardFace({ kind, position, heading, size }: { kind: BoardKind; position: [number, number, number]; heading: number; size: [number, number] }) {
  const texture = useBoardTexture(kind);
  return (
    <mesh position={position} rotation={[0, heading, 0]}>
      <planeGeometry args={size} />
      <meshLambertMaterial map={texture} color={texture ? "#ffffff" : "#F2ECD6"} />
    </mesh>
  );
}

function signFace(sign: Placed, y: number): [number, number, number] {
  return [sign.x + Math.sin(sign.heading) * 0.04, y + 1.36, sign.z + Math.cos(sign.heading) * 0.04];
}

export function Stations({
  world,
  wheelLower,
  wheelUpper,
}: {
  world: CablecarWorld;
  wheelLower: RefObject<THREE.Mesh | null>;
  wheelUpper: RefObject<THREE.Mesh | null>;
}) {
  const built = useMemo(() => buildStationAssets(world), [world]);
  useSeasonPaint(built.paint);
  useEffect(() => built.dispose, [built]);

  return (
    <group>
      {built.objects.map((object, i) => (
        <primitive key={i} object={object} />
      ))}
      <mesh ref={wheelLower} geometry={built.wheelGeo} material={built.wheelMat} position={[0, LOWER_Y + HANG, WHEEL_Z]} castShadow />
      <mesh ref={wheelUpper} geometry={built.wheelGeo} material={built.wheelMat} position={[0, UPPER_Y + HANG, -WHEEL_Z]} castShadow />
      <BoardFace kind="station" position={[0, LOWER_Y + 2.85, 134.25]} heading={Math.PI} size={[5.2, 1.02]} />
      <BoardFace kind="lower" position={signFace(world.signLower, LOWER_Y)} heading={world.signLower.heading} size={[1.52, 0.95]} />
      <BoardFace kind="upper" position={signFace(world.seasonBoard, LOWER_Y)} heading={world.seasonBoard.heading} size={[1.52, 0.95]} />
    </group>
  );
}
