import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { TORSO_X } from "./body";

/**
 * 티셔츠의 글자(18차에 Avatar.tsx 에서 이 파일로 옮겼다. 글자·크기·자리·색은 그대로다).
 * 앞면에는 "I ♥ 지역", 등에는 여행자의 이름(17차).
 */

const INK_DARK = "#345443";
const INK_LIGHT = "#F4F0E7";

/** 색이 어두운지. 어두운 티셔츠에는 밝은 글자를 쓴다. */
function isDark(hex: string): boolean {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b < 140;
}

/**
 * 티셔츠 앞면의 글자 "I ♥ 남산"(16차에 등으로 옮겼다가 17차에 다시 앞으로). 한 줄로 적는다(등에는 여행자의 이름: useNamePrint).
 * 글자는 화면 글꼴로 그리고, 하트는 여행자가 고른 색으로 직접 그린다(글꼴의 하트 기호는 기기마다 모양이 달라 쓰지 않는다).
 * 기기 안에서 작은 그림 한 장을 그릴 뿐이고, 서버나 그림 생성 기능을 쓰지 않는다.
 */
function useShirtPrint(word: string, heart: string, outfit: string): { map: THREE.CanvasTexture; aspect: number } | null {
  const print = useMemo(() => {
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    const probe = canvas.getContext("2d");
    if (!probe) return null;
    const family = getComputedStyle(document.body).fontFamily || "sans-serif";
    const size = 84;
    const gap = 20;
    const heartW = 78;
    const font = `700 ${size}px ${family}`;
    probe.font = font;
    const wI = probe.measureText("I").width;
    const wWord = probe.measureText(word).width;
    const total = wI + gap + heartW + gap + wWord;
    // 그림의 폭을 글자에 맞춘다. 글자가 길어지면 띠가 길어질 뿐, 줄을 바꾸지 않는다.
    canvas.width = Math.ceil(total + 24);
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.font = font;
    ctx.translate(12, 64);
    ctx.fillStyle = isDark(outfit) ? INK_LIGHT : INK_DARK;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillText("I", 0, 4);
    ctx.fillText(word, wI + gap + heartW + gap, 4);
    // 하트
    const cx = wI + gap + heartW / 2;
    const s = heartW / 2;
    ctx.fillStyle = heart;
    ctx.beginPath();
    ctx.moveTo(cx, s * 0.82);
    ctx.bezierCurveTo(cx - s * 1.5, -s * 0.2, cx - s * 0.75, -s * 1.15, cx, -s * 0.42);
    ctx.bezierCurveTo(cx + s * 0.75, -s * 1.15, cx + s * 1.5, -s * 0.2, cx, s * 0.82);
    ctx.fill();
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return { map, aspect: canvas.width / canvas.height };
  }, [word, heart, outfit]);
  useEffect(() => () => print?.map.dispose(), [print]);
  return print;
}

/**
 * 티셔츠 등의 여행자 이름(15차에는 등, 16차에 앞, 17차에 다시 등). 나의 여행자에서 적은 이름을 그대로 한 줄로 적는다.
 * 이름이 길면 띠가 길어지고, 등의 폭을 넘을 만큼 길면 띠의 높이가 줄어 글자가 작아진다(잘리지 않는다).
 */
function useNamePrint(name: string, outfit: string): { map: THREE.CanvasTexture; aspect: number } | null {
  const print = useMemo(() => {
    const text = name.trim();
    if (typeof document === "undefined" || !text) return null;
    const canvas = document.createElement("canvas");
    const probe = canvas.getContext("2d");
    if (!probe) return null;
    const family = getComputedStyle(document.body).fontFamily || "sans-serif";
    const font = `700 84px ${family}`;
    probe.font = font;
    canvas.width = Math.ceil(probe.measureText(text).width + 24);
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.font = font;
    ctx.fillStyle = isDark(outfit) ? INK_LIGHT : INK_DARK;
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillText(text, 12, 68);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    return { map, aspect: canvas.width / canvas.height };
  }, [name, outfit]);
  useEffect(() => () => print?.map.dispose(), [print]);
  return print;
}

/**
 * 글자가 놓이는 면: 티셔츠의 둥근 면을 따라 살짝 감싼 띠. turn 이 0이면 앞, Math.PI 면 뒤다.
 * size 는 글자 띠의 높이, maxArc 는 띠가 감쌀 수 있는 가장 넓은 각, y 는 띠의 높이 자리.
 */
function PrintBand({
  print,
  turn,
  size,
  maxArc,
  y,
}: {
  print: { map: THREE.CanvasTexture; aspect: number };
  turn: number;
  size: number;
  maxArc: number;
  y: number;
}) {
  const aspect = print.aspect;
  const band = useMemo(() => {
    // 띠의 길이를 글자에 맞춘다. 너무 길어 정한 폭을 넘으면 높이를 줄여 한 줄을 지킨다.
    const radius = 0.385;
    let height = size;
    let arc = (aspect * height) / radius;
    if (arc > maxArc) {
      height *= maxArc / arc;
      arc = maxArc;
    }
    const geometry = new THREE.CylinderGeometry(0.348, 0.364, height, 24, 1, true, -arc / 2, arc);
    // 티셔츠 몸통과 같은 비율로 눌러 겉면에 붙인다.
    geometry.scale(1.1, 1, 0.95);
    return geometry;
  }, [aspect, size, maxArc]);
  useEffect(() => () => band.dispose(), [band]);
  return (
    <mesh geometry={band} position={[0, y, 0]} rotation={[0, turn, 0]}>
      <meshLambertMaterial map={print.map} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-2} />
    </mesh>
  );
}

/**
 * 17차: 앞면에는 "I ♥ 지역", 등에는 여행자의 이름(16차와 반대). 두 글자는 거의 같은 크기다.
 * 이름은 8자까지라 등의 넓은 곳(약 ±70°)에 한 줄로 들어간다. 그보다 넓으면 높이를 줄여 잘리지 않게 한다(예전의 10자 이름).
 * 앞면의 지역 문구는 팔에 가리지 않을 폭(약 ±45°) 안에 둔다. 이름이 없으면 등은 비워 둔다.
 * 꾸미기 화면, 걷는 화면, 다른 여행자의 모습, 순간 담기의 사진이 모두 이 한 곳을 쓴다.
 */
const PRINT_SIZE = 0.17;
const PRINT_Y = 0.645;
export function ShirtPrint({ word, heart, outfit, name }: { word: string; heart: string; outfit: string; name: string }) {
  const love = useShirtPrint(word, heart, outfit);
  const tag = useNamePrint(name, outfit);
  // 2026-12-03 리디자인: 몸통을 가로로 좁힌 만큼(TORSO_X) 글자 띠도 함께 좁혀 겉면에 붙게 한다.
  return (
    <group scale={[TORSO_X, 1, 1]}>
      {love && <PrintBand print={love} turn={0} size={PRINT_SIZE} maxArc={1.55} y={PRINT_Y} />}
      {tag && <PrintBand print={tag} turn={Math.PI} size={PRINT_SIZE} maxArc={2.45} y={PRINT_Y} />}
    </group>
  );
}
