"use client";

import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { buildInstanced, enhanceFoliage, fadeNearCamera } from "@/game/core/instancing";
import { faceted } from "@/game/core/shapes";
import { WatchPost } from "@/features/shared/props3d";
import { sharedContentOn } from "@/lib/travel";
import { fencePostGeometry, fenceRailGeometry, lampGeometry } from "./models/fence";
import { benchGeometry, deckGeometry, SIGN_BOARD, signFrameGeometry } from "./models/furniture";
import { CairnStones } from "./finds/CairnStones";
import { type DullegilWorld, type Pose } from "./world";

/**
 * 18차 디자인 보완(실제 조형 개선): 벤치·평상·안내판의 뼈대·울타리·가로등의 모양은 models/ 가 빚는다.
 * 자리와 앉는 높이(BENCH_SEAT, DECK_SEAT), 안내판의 그림과 그 자리는 그대로다.
 * 같은 시설물은 도형 하나(색을 꼭짓점에 굽는다)로 이어 붙여, 벤치 넷이 그리기 호출 하나다.
 */
function useFurniture() {
  const built = useMemo(() => {
    const material = faceted("#ffffff");
    return { material, bench: benchGeometry(), deck: deckGeometry(), sign: signFrameGeometry() };
  }, []);
  useEffect(
    () => () => {
      built.material.dispose();
      built.bench.dispose();
      built.deck.dispose();
      built.sign.dispose();
    },
    [built],
  );
  return built;
}

/** 숲길의 벤치 넷을 한 번에 그린다(같은 모양, 자리와 방향만 다르다). */
function Benches({ poses, geometry, material }: { poses: Pose[]; geometry: THREE.BufferGeometry; material: THREE.Material }) {
  const mesh = useMemo(
    () =>
      buildInstanced(
        geometry,
        material,
        poses,
        (b, _i, d) => {
          d.position.set(b.x, b.y, b.z);
          d.rotation.set(0, b.heading, 0);
        },
        { castShadow: true, receiveShadow: true },
      ),
    [poses, geometry, material],
  );
  useEffect(() => () => mesh.dispose(), [mesh]);
  return <primitive object={mesh} />;
}

function Deck({ pose, geometry, material }: { pose: Pose; geometry: THREE.BufferGeometry; material: THREE.Material }) {
  return <mesh geometry={geometry} material={material} position={[pose.x, pose.y, pose.z]} rotation={[0, pose.heading, 0]} castShadow receiveShadow />;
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

function SignBoard({ pose, geometry }: { pose: Pose; geometry: THREE.BufferGeometry }) {
  const texture = useSignTexture();
  const group = useRef<THREE.Group>(null);
  // 뼈대는 따로 재질을 쓴다: 아래에서 비침 처리를 이 재질에 붙이므로, 벤치·평상과 나눠 쓰면 그것들까지 비쳐 버린다.
  const frameMaterial = useMemo(() => faceted("#ffffff"), []);
  useEffect(() => () => frameMaterial.dispose(), [frameMaterial]);
  // 맞은편의 관찰소를 바라볼 때 카메라가 이 안내판 바로 뒤에 온다. 그때 화면을 덮지 않게 한다.
  useLayoutEffect(() => {
    if (group.current) fadeNearCamera(group.current);
  }, []);
  const face = SIGN_BOARD.face;
  return (
    <group ref={group} position={[pose.x, pose.y, pose.z]} rotation={[0, pose.heading, 0]}>
      {/* 기둥·판·액자 테·지붕(models/furniture). 그림 판의 자리와 크기는 예전과 같다. */}
      <mesh geometry={geometry} material={frameMaterial} castShadow />
      <mesh position={[0, SIGN_BOARD.y, face.z]}>
        <planeGeometry args={[face.width, face.height]} />
        <meshLambertMaterial map={texture} color={texture ? "#ffffff" : "#F2ECD6"} />
      </mesh>
    </group>
  );
}

/**
 * 방문자가 올린 돌의 수만큼 자라는 돌탑. 수는 기기에 저장된다.
 * 18차: 돌의 모양(밑돌·조약돌·이끼)과 새 돌이 내려앉는 움직임은 finds/CairnStones.tsx 에 있다(작은 발견과 함께 다듬었다).
 */
function Cairn({ pose }: { pose: Pose }) {
  return <CairnStones pose={pose} />;
}

function FenceAndLamps({ world }: { world: DullegilWorld }) {
  const meshes = useMemo(() => {
    // 18차 디자인 보완: 받침돌을 딛은 통나무 기둥(띠와 깎은 마구리), 통나무 가로대, 팔각 받침과 등롱이 있는 가로등(models/fence).
    const postGeo = fencePostGeometry();
    const railGeo = fenceRailGeometry();
    const postMat = faceted("#ffffff");
    const railMat = faceted("#ffffff");
    const RAIL = new THREE.Color("#B8956C");

    const lamp = lampGeometry();
    const poleMat = faceted("#ffffff");
    const headMat = faceted("#F6EFD6", { emissive: "#F3E4B0", emissiveIntensity: 0.3 });

    // 가로등은 길 바로 옆에 서 있어서, 카메라 앞을 가릴 때는 비쳐 보이게 한다.
    enhanceFoliage(poleMat, { fadeNear: 3, fadeFar: 5 });
    enhanceFoliage(headMat, { fadeNear: 3, fadeFar: 5 });

    const lampPlace = (l: Pose, _i: number, d: THREE.Object3D) => {
      d.position.set(l.x, l.y - 0.05, l.z);
      d.rotation.set(0, l.heading, 0);
    };
    // 기둥과 가로대마다 나무의 밝기를 조금씩 달리한다(같은 통나무를 복사한 것처럼 보이지 않게).
    const shade = (i: number, spread: number) => 1 + (((i * 0.618) % 1) - 0.5) * spread;

    return [
      buildInstanced(
        postGeo,
        postMat,
        world.fencePosts,
        (p, i, d, c) => {
          d.position.set(p.x, p.y - 0.06, p.z);
          d.rotation.set(0, p.heading + i * 1.3, 0);
          c.setScalar(shade(i, 0.16));
        },
        { castShadow: true },
      ),
      buildInstanced(
        railGeo,
        railMat,
        world.fenceRails,
        (r, i, d, c) => {
          d.position.set(r.x, r.y, r.z);
          d.rotation.order = "YXZ";
          d.rotation.set(r.pitch, r.yaw, 0);
          d.scale.set(1, 1, r.length);
          c.copy(RAIL).multiplyScalar(shade(i + 3, 0.14));
        },
        { castShadow: true },
      ),
      buildInstanced(lamp.frame, poleMat, world.lamps, lampPlace, { castShadow: true }),
      buildInstanced(lamp.glass, headMat, world.lamps, lampPlace),
    ];
  }, [world]);

  useEffect(() => {
    return () => {
      for (const m of meshes) {
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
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
  const furniture = useFurniture();
  return (
    <group>
      <Benches poses={world.benches} geometry={furniture.bench} material={furniture.material} />
      <Deck pose={world.deck} geometry={furniture.deck} material={furniture.material} />
      <SignBoard pose={world.sign} geometry={furniture.sign} />
      {sharedContentOn() && <WatchPost x={world.watch.x} y={world.watch.y} z={world.watch.z} heading={world.watch.heading} />}
      <Cairn pose={world.cairn} />
      <FenceAndLamps world={world} />
    </group>
  );
}
