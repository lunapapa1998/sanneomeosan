"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { buildInstanced, enhanceFoliage, fadeNearCamera } from "@/game/core/instancing";
import { mulberry32 } from "@/game/core/math";
import { useGame } from "@/game/core/store";
import { WatchPost } from "@/features/shared/props3d";
import { sharedContentOn } from "@/lib/travel";
import { BENCH_SEAT, DECK_SEAT, type DullegilWorld, type Pose } from "./world";

const WOOD = "#BC9469";
const WOOD_DARK = "#7C5E45";
const WOOD_PALE = "#D3B48A";

function Wood({ color = WOOD }: { color?: string }) {
  return <meshLambertMaterial color={color} flatShading />;
}

function Bench({ pose }: { pose: Pose }) {
  return (
    <group position={[pose.x, pose.y, pose.z]} rotation={[0, pose.heading, 0]}>
      <mesh position={[0, BENCH_SEAT - 0.035, 0.02]} castShadow receiveShadow>
        <boxGeometry args={[1.7, 0.07, 0.5]} />
        <Wood />
      </mesh>
      <mesh position={[0, 0.84, -0.25]} rotation={[-0.14, 0, 0]} castShadow>
        <boxGeometry args={[1.7, 0.4, 0.06]} />
        <Wood color={WOOD_PALE} />
      </mesh>
      {[-0.72, 0.72].map((x) => (
        <group key={x}>
          <mesh position={[x, 0.21, 0.02]} castShadow>
            <boxGeometry args={[0.08, 0.42, 0.44]} />
            <Wood color={WOOD_DARK} />
          </mesh>
          <mesh position={[x, 0.52, -0.25]} rotation={[-0.14, 0, 0]} castShadow>
            <boxGeometry args={[0.07, 1.04, 0.07]} />
            <Wood color={WOOD_DARK} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Deck({ pose }: { pose: Pose }) {
  const planks = [-1.02, -0.68, -0.34, 0, 0.34, 0.68, 1.02];
  return (
    <group position={[pose.x, pose.y, pose.z]} rotation={[0, pose.heading, 0]}>
      {planks.map((x, i) => (
        <mesh key={x} position={[x, DECK_SEAT - 0.03, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.31, 0.06, 2.4]} />
          <Wood color={i % 2 ? WOOD : WOOD_PALE} />
        </mesh>
      ))}
      {[-1.08, 1.08].map((z) => (
        <mesh key={z} position={[0, DECK_SEAT - 0.12, z]} castShadow>
          <boxGeometry args={[2.36, 0.12, 0.1]} />
          <Wood color={WOOD_DARK} />
        </mesh>
      ))}
      {[
        [-1.05, -1.05],
        [1.05, -1.05],
        [-1.05, 1.05],
        [1.05, 1.05],
      ].map(([x, z]) => (
        <mesh key={`${x}:${z}`} position={[x, (DECK_SEAT - 0.06) / 2, z]} castShadow>
          <boxGeometry args={[0.13, DECK_SEAT - 0.06, 0.13]} />
          <Wood color={WOOD_DARK} />
        </mesh>
      ))}
    </group>
  );
}

const SIGN_SCALE = 2;

/** 안내판 그림을 다시 그린다. 글꼴 파일을 따로 싣지 않고 화면에 이미 불러온 글꼴을 쓴다. */
function drawSign(texture: THREE.CanvasTexture, display: string, body: string): void {
  const canvas = texture.image as HTMLCanvasElement;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  // 적어 둔 좌표(640 × 400)의 두 배로 크게 그린다. 숲의 관찰소의 판과 같은 선명도다(15차).
  ctx.setTransform(SIGN_SCALE, 0, 0, SIGN_SCALE, 0, 0);
  ctx.fillStyle = "#F2ECD6";
  ctx.fillRect(0, 0, 640, 400);
  ctx.strokeStyle = "#C9BD98";
  ctx.lineWidth = 6;
  ctx.strokeRect(14, 14, 612, 372);

  ctx.fillStyle = "#24382E";
  ctx.textBaseline = "alphabetic";
  ctx.font = `700 84px ${display}`;
  ctx.fillText("남산둘레길", 48, 128);
  ctx.fillStyle = "#4E6A58";
  ctx.font = `400 30px ${body}`;
  ctx.fillText("숲을 한 바퀴 도는 길", 52, 180);

  // 한 바퀴 도는 길을 선 하나로.
  ctx.strokeStyle = "#3F6B4F";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(108, 300);
  ctx.bezierCurveTo(70, 232, 190, 212, 262, 240);
  ctx.bezierCurveTo(350, 274, 420, 206, 512, 232);
  ctx.bezierCurveTo(592, 256, 580, 342, 492, 346);
  ctx.bezierCurveTo(390, 350, 330, 316, 240, 344);
  ctx.bezierCurveTo(180, 362, 130, 342, 108, 300);
  ctx.stroke();
  ctx.fillStyle = "#EBC56A";
  ctx.beginPath();
  ctx.arc(512, 232, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#24382E";
  ctx.font = `400 24px ${body}`;
  ctx.fillText("지금 여기", 468, 198);
  texture.needsUpdate = true;
}

function useSignTexture(): THREE.CanvasTexture | null {
  const texture = useMemo(() => {
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.width = 640 * SIGN_SCALE;
    canvas.height = 400 * SIGN_SCALE;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  }, []);

  useEffect(() => {
    if (!texture) return;
    const styles = getComputedStyle(document.documentElement);
    const display = styles.getPropertyValue("--font-round").trim() || "sans-serif";
    const body = styles.getPropertyValue("--font-sans-kr").trim() || "sans-serif";
    let cancelled = false;
    drawSign(texture, display, body);
    // 글꼴이 늦게 도착하면 한 번 더 그린다.
    document.fonts
      .load(`700 84px ${display}`, "남산둘레길")
      .then(() => document.fonts.load(`400 30px ${body}`, "숲을 한 바퀴 도는 길"))
      .then(() => {
        if (!cancelled) drawSign(texture, display, body);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [texture]);

  useEffect(() => () => texture?.dispose(), [texture]);
  return texture;
}

function SignBoard({ pose }: { pose: Pose }) {
  const texture = useSignTexture();
  const group = useRef<THREE.Group>(null);
  // 맞은편의 관찰소를 바라볼 때 카메라가 이 안내판 바로 뒤에 온다. 그때 화면을 덮지 않게 한다.
  useLayoutEffect(() => {
    if (group.current) fadeNearCamera(group.current);
  }, []);
  return (
    <group ref={group} position={[pose.x, pose.y, pose.z]} rotation={[0, pose.heading, 0]}>
      {[-0.86, 0.86].map((x) => (
        <mesh key={x} position={[x, 1.05, 0]} castShadow>
          <boxGeometry args={[0.12, 2.1, 0.12]} />
          <Wood color={WOOD_DARK} />
        </mesh>
      ))}
      <mesh position={[0, 1.36, 0]} castShadow>
        <boxGeometry args={[1.62, 1.04, 0.07]} />
        <meshLambertMaterial color="#E9E0C6" flatShading />
      </mesh>
      <mesh position={[0, 1.36, 0.04]}>
        <planeGeometry args={[1.52, 0.95]} />
        <meshLambertMaterial map={texture} color={texture ? "#ffffff" : "#F2ECD6"} />
      </mesh>
      {[0.5, -0.5].map((tilt) => (
        <mesh key={tilt} position={[0, 2.13, tilt > 0 ? 0.15 : -0.15]} rotation={[tilt, 0, 0]} castShadow>
          <boxGeometry args={[2.1, 0.06, 0.4]} />
          <Wood color={WOOD_DARK} />
        </mesh>
      ))}
    </group>
  );
}

const BASE_STONES = 4;

/** 방문자가 올린 돌의 수만큼 자라는 돌탑. 수는 기기에 저장된다. */
function Cairn({ pose }: { pose: Pose }) {
  const added = useGame((s) => s.profile.cairnStones);
  const stones = useMemo(() => {
    const rng = mulberry32(77);
    const out: { y: number; r: number; x: number; z: number; spin: number; shade: number }[] = [];
    let y = 0;
    const total = BASE_STONES + added;
    for (let i = 0; i < total; i++) {
      const base = i < BASE_STONES;
      const r = base ? 0.36 - i * 0.045 : Math.max(0.085, 0.19 - (i - BASE_STONES) * 0.012);
      const h = r * 0.56;
      out.push({
        y: y + h * 0.5,
        r,
        x: (rng() - 0.5) * r * 0.3,
        z: (rng() - 0.5) * r * 0.3,
        spin: rng() * 6.28,
        shade: rng(),
      });
      y += h * 0.92;
    }
    return out;
  }, [added]);

  return (
    <group position={[pose.x, pose.y - 0.04, pose.z]} scale={1.5}>
      {stones.map((s, i) => (
        <mesh key={i} position={[s.x, s.y, s.z]} rotation={[0, s.spin, 0]} scale={[s.r, s.r * 0.56, s.r * 0.88]} castShadow receiveShadow>
          <dodecahedronGeometry args={[1, 0]} />
          <meshLambertMaterial color={i >= BASE_STONES ? "#C3C1B2" : s.shade > 0.5 ? "#A5A69A" : "#93968D"} flatShading />
        </mesh>
      ))}
    </group>
  );
}

function FenceAndLamps({ world }: { world: DullegilWorld }) {
  const meshes = useMemo(() => {
    const postGeo = new THREE.BoxGeometry(0.13, 1.02, 0.13);
    postGeo.translate(0, 0.46, 0);
    const railGeo = new THREE.BoxGeometry(0.06, 0.09, 1);
    const postMat = new THREE.MeshLambertMaterial({ flatShading: true });
    const railMat = new THREE.MeshLambertMaterial({ flatShading: true });
    const POST = new THREE.Color("#9C7B58");
    const RAIL = new THREE.Color("#B8956C");

    const poleGeo = new THREE.CylinderGeometry(0.045, 0.07, 2.9, 6, 1);
    poleGeo.translate(0, 1.45, 0);
    const headGeo = new THREE.BoxGeometry(0.3, 0.36, 0.3);
    headGeo.translate(0, 3.06, 0);
    const capGeo = new THREE.ConeGeometry(0.3, 0.22, 4, 1);
    capGeo.rotateY(Math.PI / 4);
    capGeo.translate(0, 3.35, 0);
    const poleMat = new THREE.MeshLambertMaterial({ flatShading: true, color: "#56635A" });
    const headMat = new THREE.MeshLambertMaterial({ flatShading: true, color: "#F6EFD6", emissive: "#F3E4B0", emissiveIntensity: 0.25 });

    // 가로등은 길 바로 옆에 서 있어서, 카메라 앞을 가릴 때는 비쳐 보이게 한다.
    enhanceFoliage(poleMat, { fadeNear: 3, fadeFar: 5 });
    enhanceFoliage(headMat, { fadeNear: 3, fadeFar: 5 });

    const lampPlace = (l: Pose, _i: number, d: THREE.Object3D) => {
      d.position.set(l.x, l.y - 0.05, l.z);
      d.rotation.set(0, l.heading, 0);
    };

    return [
      buildInstanced(
        postGeo,
        postMat,
        world.fencePosts,
        (p, _i, d, c) => {
          d.position.set(p.x, p.y - 0.06, p.z);
          d.rotation.set(0, p.heading, 0);
          c.copy(POST);
        },
        { castShadow: true },
      ),
      buildInstanced(
        railGeo,
        railMat,
        world.fenceRails,
        (r, _i, d, c) => {
          d.position.set(r.x, r.y, r.z);
          d.rotation.order = "YXZ";
          d.rotation.set(r.pitch, r.yaw, 0);
          d.scale.set(1, 1, r.length);
          c.copy(RAIL);
        },
        { castShadow: true },
      ),
      buildInstanced(poleGeo, poleMat, world.lamps, lampPlace, { castShadow: true }),
      buildInstanced(headGeo, headMat, world.lamps, lampPlace),
      buildInstanced(capGeo, poleMat, world.lamps, lampPlace, { castShadow: true }),
    ];
  }, [world]);

  useEffect(() => {
    return () => {
      for (const m of meshes) {
        m.geometry.dispose();
        m.dispose();
      }
    };
  }, [meshes]);

  return (
    <group>
      {meshes.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
    </group>
  );
}

export function Props({ world }: { world: DullegilWorld }) {
  return (
    <group>
      {world.benches.map((b, i) => (
        <Bench key={i} pose={b} />
      ))}
      <Deck pose={world.deck} />
      <SignBoard pose={world.sign} />
      {sharedContentOn() && <WatchPost x={world.watch.x} y={world.watch.y} z={world.watch.z} heading={world.watch.heading} />}
      <Cairn pose={world.cairn} />
      <FenceAndLamps world={world} />
    </group>
  );
}
