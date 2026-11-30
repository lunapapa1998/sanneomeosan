"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { DROP_MS, usePostbox } from "@/features/album/postbox";
import { fadeNearCamera } from "@/game/core/instancing";
import { sharedContentOn } from "@/lib/travel";
import { useFeed } from "./api";

/**
 * 공동 콘텐츠가 3D 공간에 놓이는 자리들: 숲의 관찰소(둘레길), 사진 우체통(케이블카 승강장), 객실의 액자.
 * 모델 파일 없이 기본 도형으로 만든다.
 */

const WOOD = "#BC9469";
const WOOD_DARK = "#7C5E45";
const IVORY = "#F4F0E7";
const SAN = "#345443";

interface BoardLine {
  text: string;
  size: number;
  y: number;
  color?: string;
  /** 제목이면 화면의 제목 글꼴(서울알림체)로, 아니면 본문 글꼴로 그린다. 둘레길 안내판과 같은 규칙이다. */
  title?: boolean;
}

function drawBoard(texture: THREE.CanvasTexture, lines: BoardLine[], background: string): void {
  const canvas = texture.image as HTMLCanvasElement;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  // 그림은 적어 둔 크기의 몇 배로 크게 그린다(scale). 가까이에서 보아도 글자의 가장자리가 번지지 않는다.
  const scale = (texture.userData.scale as number | undefined) ?? 1;
  const width = canvas.width / scale;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, canvas.height / scale);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const styles = getComputedStyle(document.documentElement);
  const titleFamily = styles.getPropertyValue("--font-round").trim() || "sans-serif";
  const bodyFamily = styles.getPropertyValue("--font-sans-kr").trim() || getComputedStyle(document.body).fontFamily || "sans-serif";
  for (const line of lines) {
    ctx.font = line.title ? `700 ${line.size}px ${titleFamily}` : `${lines.some((l) => l.title) ? 400 : 600} ${line.size}px ${bodyFamily}`;
    ctx.fillStyle = line.color ?? SAN;
    ctx.fillText(line.text, width / 2, line.y, width - 40);
  }
  texture.needsUpdate = true;
}

/** 글자를 그린 작은 판. 화면 글꼴이 준비되면 한 번 더 그린다. */
function useBoardTexture(lines: BoardLine[], width = 512, height = 320, background = IVORY, scale = 1): THREE.CanvasTexture {
  const texture = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = width * scale;
    canvas.height = height * scale;
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
    map.userData.scale = scale;
    return map;
  }, [width, height, scale]);
  const sign = JSON.stringify(lines);

  useEffect(() => {
    let alive = true;
    const parsed = JSON.parse(sign) as BoardLine[];
    drawBoard(texture, parsed, background);
    void document.fonts?.ready.then(() => {
      if (alive) drawBoard(texture, parsed, background);
    });
    return () => {
      alive = false;
    };
  }, [texture, sign, background]);

  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

/** 숲의 관찰소: 지붕이 있는 작은 나무 게시대. 여행자들이 남산에서 만난 것을 건네고 보는 곳. */
export function WatchPost({ x, y, z, heading }: { x: number; y: number; z: number; heading: number }) {
  // 15차: 둘레길 안내판과 같은 품질로 맞춘다. 그림의 가로세로 비를 판(1.62 × 0.62m)과 똑같이 잡아 글자가 옆으로 늘어나지 않게 하고,
  // 두 배로 크게 그려 선명하게 한다. 제목은 안내판과 같은 제목 글꼴, 둘째 줄은 본문 글꼴이다. 글의 내용은 그대로다.
  const board = useBoardTexture(
    [
      { text: "숲의 관찰소", size: 84, y: 98, title: true },
      // 16차: 판의 둘째 줄도 관찰소의 핵심 문장으로 바꿨다("이번 주, 숲에서 만난 것들."은 내렸다).
      { text: "오늘, 숲에서 무엇을 만났나요?", size: 31, y: 182, color: "#4E6A58" },
    ],
    648,
    248,
    IVORY,
    2,
  );
  const group = useRef<THREE.Group>(null);
  // 맞은편의 안내판을 바라볼 때 카메라가 이 게시대 바로 뒤에 온다. 그때 화면을 덮지 않게 한다.
  useLayoutEffect(() => {
    if (group.current) fadeNearCamera(group.current);
  }, []);
  return (
    <group ref={group} position={[x, y, z]} rotation={[0, heading, 0]}>
      {[-0.95, 0.95].map((px) => (
        <mesh key={px} position={[px, 1.15, 0]} castShadow>
          <boxGeometry args={[0.13, 2.3, 0.13]} />
          <meshLambertMaterial color={WOOD_DARK} flatShading />
        </mesh>
      ))}
      {/* 맞배지붕 */}
      {[0.5, -0.5].map((tilt) => (
        <mesh key={tilt} position={[0, 2.38, tilt > 0 ? 0.24 : -0.24]} rotation={[tilt, 0, 0]} castShadow>
          <boxGeometry args={[2.4, 0.07, 0.62]} />
          <meshLambertMaterial color={WOOD_DARK} flatShading />
        </mesh>
      ))}
      {/* 게시판 */}
      <mesh position={[0, 1.45, 0]} castShadow>
        <boxGeometry args={[1.78, 1.2, 0.08]} />
        <meshLambertMaterial color={WOOD} flatShading />
      </mesh>
      <mesh position={[0, 1.66, 0.045]}>
        <planeGeometry args={[1.62, 0.62]} />
        <meshLambertMaterial map={board} />
      </mesh>
      {/* 아직 아무것도 붙지 않은 빈 쪽지 세 장(다른 여행자의 사진을 흉내 내지 않는다) */}
      {[
        { px: -0.52, color: "#91C3E7", spin: 0.05 },
        { px: 0, color: IVORY, spin: -0.04 },
        { px: 0.52, color: "#B7A7D8", spin: 0.03 },
      ].map((card) => (
        <mesh key={card.px} position={[card.px, 1.1, 0.046]} rotation={[0, 0, card.spin]}>
          <planeGeometry args={[0.4, 0.3]} />
          <meshLambertMaterial color={card.color} />
        </mesh>
      ))}
      {/* 선반 */}
      <mesh position={[0, 0.8, 0.16]} castShadow>
        <boxGeometry args={[1.78, 0.06, 0.34]} />
        <meshLambertMaterial color={WOOD} flatShading />
      </mesh>
    </group>
  );
}

/** 여행자의 사진 우체통: 승강장 대합실 문 옆에 선다. */
/**
 * 18차 후속(지시 22, 6단계): 여행자가 넣은 엽서가 우체통의 틈으로 들어가는 짧은 움직임.
 * 우체통 앞 손높이에서 출발해 틈 앞까지 올라온 뒤 틈 속으로 미끄러져 사라지고, 깃발이 한 번 까딱인다.
 */
function stepDrop(g: THREE.Group | null, flag: THREE.Group | null): void {
  if (!g) return;
  const at = usePostbox.getState().dropAt;
  const t = at === null ? 2 : (performance.now() - at) / DROP_MS;
  if (t < 0 || t >= 1) {
    g.visible = false;
    if (flag) flag.rotation.x = 0;
    return;
  }
  g.visible = true;
  // 앞 0.55m·손높이 0.95m → 틈 앞(높이 1.42m) → 틈 속.
  const rise = Math.min(1, t / 0.62);
  const ease = 1 - (1 - rise) ** 3;
  const slide = Math.max(0, (t - 0.62) / 0.38);
  g.position.set(0, 0.95 + (1.42 - 0.95) * ease, 0.55 - 0.27 * ease - 0.22 * slide);
  g.rotation.set(-0.25 * (1 - ease), 0, 0);
  g.scale.setScalar(1 - 0.15 * slide);
  if (flag) flag.rotation.x = t > 0.7 ? Math.sin((t - 0.7) * 20) * 0.35 * (1 - t) : 0;
}

export function Postbox({ x, y, z, heading }: { x: number; y: number; z: number; heading: number }) {
  const plate = useBoardTexture([{ text: "사진 우체통", size: 58, y: 64 }], 384, 128);
  const card = useRef<THREE.Group>(null);
  const flag = useRef<THREE.Group>(null);
  useFrame(() => stepDrop(card.current, flag.current));
  // 엽서를 넣는 장면이 여행자를 세울 자리와 카메라 방향을 알 수 있게, 이 우체통의 자리를 알려 둔다.
  useEffect(() => {
    usePostbox.setState({ spot: { x, z, heading } });
    return () => usePostbox.setState({ spot: null });
  }, [x, z, heading]);
  return (
    <group position={[x, y, z]} rotation={[0, heading, 0]}>
      {/* 엽서를 넣는 순간에만 보이는 엽서 한 장(stepDrop 이 움직인다). */}
      <group ref={card} visible={false}>
        <mesh>
          <boxGeometry args={[0.2, 0.135, 0.006]} />
          <meshLambertMaterial color={IVORY} />
        </mesh>
        <mesh position={[0, 0.012, 0.0035]}>
          <planeGeometry args={[0.17, 0.085]} />
          <meshBasicMaterial color="#91C3E7" />
        </mesh>
      </group>
      <mesh position={[0, 0.5, 0]} castShadow>
        <cylinderGeometry args={[0.07, 0.09, 1, 10]} />
        <meshLambertMaterial color="#5A5F58" flatShading />
      </mesh>
      <mesh position={[0, 0.04, 0]}>
        <cylinderGeometry args={[0.26, 0.3, 0.08, 12]} />
        <meshLambertMaterial color="#5A5F58" flatShading />
      </mesh>
      {/* 몸통과 둥근 지붕 */}
      <mesh position={[0, 1.24, 0]} castShadow>
        <boxGeometry args={[0.6, 0.62, 0.46]} />
        <meshLambertMaterial color={SAN} flatShading />
      </mesh>
      <mesh position={[0, 1.55, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.23, 0.23, 0.6, 14, 1, false, 0, Math.PI]} />
        <meshLambertMaterial color={SAN} flatShading />
      </mesh>
      {/* 사진을 넣는 틈과 이름판 */}
      <mesh position={[0, 1.42, 0.232]}>
        <planeGeometry args={[0.4, 0.045]} />
        <meshBasicMaterial color="#1E2D25" />
      </mesh>
      <mesh position={[0, 1.2, 0.232]}>
        <planeGeometry args={[0.46, 0.155]} />
        <meshLambertMaterial map={plate} />
      </mesh>
      {/* 깃발: 엽서가 들어가면 한 번 까딱인다. 아래 끝(높이 1.23m)을 축으로 돈다. */}
      <group ref={flag} position={[0.33, 1.23, 0]}>
        <mesh position={[0, 0.17, 0]} castShadow>
          <boxGeometry args={[0.03, 0.34, 0.03]} />
          <meshLambertMaterial color={IVORY} />
        </mesh>
        <mesh position={[0, 0.3, 0.09]}>
          <boxGeometry args={[0.03, 0.12, 0.18]} />
          <meshLambertMaterial color="#91C3E7" />
        </mesh>
      </group>
    </group>
  );
}

/** 사진이 바뀌는 간격(초). */
const FRAME_EVERY = 7;

/**
 * 케이블카 객실의 작은 액자. 여행자들이 건넨 최근 남산 사진을 차례로 보여 준다.
 * 도착한 사진이 없으면 빈 액자로 둔다. 허리 높이 벽 안쪽에 걸어 창밖 풍경을 가리지 않는다.
 */
export function CabinFrame({ position, rotationY }: { position: [number, number, number]; rotationY: number }) {
  const list = useFeed((s) => s.lists.postcard);
  const load = useFeed((s) => s.load);
  const picture = useRef<THREE.MeshBasicMaterial>(null);
  const urls = (list ?? [])
    .filter((p) => p.thumbUrl)
    .slice(0, 6)
    .map((p) => p.thumbUrl as string);
  const key = urls.join("|");

  useEffect(() => {
    if (sharedContentOn()) load("postcard");
  }, [load]);

  const textures = useMemo(() => {
    const loader = new THREE.TextureLoader();
    return key
      ? key.split("|").map((url) => {
          const map = loader.load(url);
          map.colorSpace = THREE.SRGBColorSpace;
          return map;
        })
      : [];
  }, [key]);
  useEffect(() => () => textures.forEach((t) => t.dispose()), [textures]);

  useFrame(({ clock }) => {
    const material = picture.current;
    if (!material) return;
    const ready = textures.filter((t) => t.image);
    const next = ready.length > 0 ? ready[Math.floor(clock.elapsedTime / FRAME_EVERY) % ready.length] : null;
    if (material.map !== next) {
      if (next) {
        // 사진의 비율이 액자와 달라도 찌그러지지 않게 가운데를 잘라 채운다.
        const image = next.image as { width: number; height: number };
        const ratio = image.width / image.height / (0.43 / 0.33);
        if (ratio > 1) {
          next.repeat.set(1 / ratio, 1);
          next.offset.set((1 - 1 / ratio) / 2, 0);
        } else {
          next.repeat.set(1, ratio);
          next.offset.set(0, (1 - ratio) / 2);
        }
      }
      material.map = next;
      material.color.set(next ? "#ffffff" : IVORY);
      material.needsUpdate = true;
    }
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* 서서 내려다보는 눈에 잘 들어오도록 위쪽을 조금 뒤로 젖힌다. */}
      <group rotation={[-0.22, 0, 0]}>
      <mesh>
        <boxGeometry args={[0.5, 0.4, 0.035]} />
        <meshLambertMaterial color={WOOD_DARK} flatShading />
      </mesh>
      <mesh position={[0, 0, 0.019]}>
        <planeGeometry args={[0.43, 0.33]} />
        <meshBasicMaterial ref={picture} color={IVORY} toneMapped={false} />
      </mesh>
      </group>
    </group>
  );
}
