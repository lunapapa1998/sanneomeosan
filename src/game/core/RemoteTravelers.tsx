"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { useJournal } from "@/lib/journal";
import { eyeStage, heartColor, isHatOpen, isOutfitOpen, regionIdsOf } from "@/lib/traveler";
import { Avatar, type AvatarMotion } from "./Avatar";
import { damp, lerp, wrapAngle } from "./math";
import { useGame } from "./store";
import { joinRoom, leaveRoom, MAX_VISIBLE_PEERS, peerSpots, updateMe, useTogether, type Me, type Peer } from "./together";
import type { SpaceId } from "./types";

/** 이름표가 머리 위에 뜨는 높이(서 있을 때 / 누웠을 때). */
const LABEL_Y = 2.3;
const LABEL_Y_LYING = 1.25;
/** 이만큼 멀어진 자리는 걸어온 것이 아니라 옮겨 간 것으로 보고 바로 세운다. */
const SNAP_DISTANCE = 7;

/**
 * 공간에 들어와 있는 동안 그 공간의 방에 연결한다. 공간을 옮기거나 떠나면 이전 연결을 정리한다.
 * 함께 걷기를 꺼 두었으면 연결하지 않는다.
 */
export function useTogetherRoom(spaceId: SpaceId): void {
  const playing = useGame((s) => s.phase === "playing");
  const together = useGame((s) => s.profile.together);
  const nickname = useGame((s) => s.profile.nickname);
  const outfit = useGame((s) => s.profile.outfit);
  const hat = useGame((s) => s.profile.hat);
  const heartNow = useGame((s) => s.profile.heart);
  const stamps = useJournal((s) => s.stamps);
  const visited = useJournal((s) => s.visited);
  const unlocks = { regionIds: regionIdsOf(stamps), visited };
  // 하트 색은 고르는 동안 계속 바뀐다. 손을 뗀 뒤의 색만 한 번 알린다(서버에 잦은 알림을 보내지 않는다).
  const [heart, setHeart] = useState(heartNow);
  useEffect(() => {
    const timer = window.setTimeout(() => setHeart(heartNow), 900);
    return () => window.clearTimeout(timer);
  }, [heartNow]);
  // 열려 있지 않은 옷이나 장식은 다른 여행자에게도 기본 모습으로 보인다.
  const me: Me = {
    nickname,
    outfit: isOutfitOpen(outfit, unlocks) ? outfit : "white",
    hat: hat && isHatOpen(hat, unlocks) ? hat : null,
    eyes: eyeStage(unlocks.regionIds),
    heart: heartColor(heart),
  };
  const meRef = useRef(me);
  const sign = `${me.nickname}|${me.outfit}|${me.hat}|${me.eyes}|${me.heart}`;

  useEffect(() => {
    meRef.current = me;
    updateMe(me);
    // sign 이 내 모습의 모든 값을 담고 있다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sign]);

  useEffect(() => {
    if (!playing || !together) return;
    void joinRoom(spaceId, meRef.current);
    return () => leaveRoom();
  }, [playing, together, spaceId]);
}

/** 이름표 한 장. 화면 글꼴로 작은 그림을 그려 머리 위에 띄운다. */
function useNameTag(name: string): THREE.SpriteMaterial {
  const material = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 384;
    canvas.height = 96;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.font = `600 44px ${getComputedStyle(document.body).fontFamily || "sans-serif"}`;
      const width = Math.min(ctx.measureText(name).width + 56, 380);
      const left = (384 - width) / 2;
      ctx.fillStyle = "rgba(244, 240, 231, 0.96)";
      ctx.beginPath();
      ctx.roundRect(left, 14, width, 68, 34);
      ctx.fill();
      ctx.fillStyle = "#345443";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(name, 192, 50, 330);
    }
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    // 안개에 묻혀 글자가 흐려지지 않게 한다.
    return new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false });
  }, [name]);

  useEffect(
    () => () => {
      material.map?.dispose();
      material.dispose();
    },
    [material],
  );
  return material;
}

/** 다른 여행자 한 명. 나와 같은 모델을 쓰고, 받은 자리 사이를 부드럽게 이어 걷는다. */
function RemoteTraveler({ peer }: { peer: Peer }) {
  const group = useRef<THREE.Group>(null);
  const tag = useRef<THREE.Sprite>(null);
  const motion = useRef<AvatarMotion>({ phase: 0, moving: 0, sit: 0, lie: 0, recline: 0 });
  const body = useRef({ x: 0, y: 0, z: 0, heading: 0, placed: false });
  const nameTag = useNameTag(peer.nickname);

  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const spot = peerSpots.get(peer.id);
    const g = group.current;
    if (!g) return;
    // 아직 자리를 알려 오지 않은 여행자는 그리지 않는다.
    if (!spot) {
      g.visible = false;
      if (tag.current) tag.current.visible = false;
      return;
    }
    const b = body.current;
    const m = motion.current;
    const far = Math.hypot(spot.x - b.x, spot.z - b.z) > SNAP_DISTANCE;
    if (!b.placed || far) {
      b.x = spot.x;
      b.y = spot.y;
      b.z = spot.z;
      b.heading = spot.heading;
      b.placed = true;
    }
    const k = damp(9, dt);
    const nx = lerp(b.x, spot.x, k);
    const nz = lerp(b.z, spot.z, k);
    const speed = Math.hypot(nx - b.x, nz - b.z) / dt;
    b.x = nx;
    b.z = nz;
    b.y = lerp(b.y, spot.y, damp(10, dt));
    b.heading += wrapAngle(spot.heading - b.heading) * damp(8, dt);

    m.recline = spot.recline;
    m.prop = spot.prop;
    m.sit = lerp(m.sit, spot.pose === "sit" ? 1 : 0, damp(8, dt));
    m.lie = lerp(m.lie, spot.pose === "lie" ? 1 : 0, damp(5, dt));
    // 16차: 명상 자세도 그 여행자의 화면과 같은 모양으로 보인다(머리 위의 표시나 효과는 붙이지 않는다).
    const floorPose = spot.pose === "relax" || spot.pose === "lotus" || spot.pose === "hug" ? spot.pose : null;
    if (floorPose) m.floorPose = floorPose;
    m.floor = lerp(m.floor ?? 0, floorPose ? 1 : 0, damp(6, dt));
    m.moving = lerp(m.moving, Math.min(speed / 4.2, 1.4), damp(10, dt));
    m.phase += speed * dt * 2.3;

    const shown = spot.pose !== "hidden";
    g.visible = shown;
    g.position.set(b.x, b.y, b.z);
    g.rotation.set(-(Math.PI / 2 - spot.recline) * m.lie, b.heading, 0, "YXZ");
    if (tag.current) {
      tag.current.visible = shown;
      tag.current.position.set(b.x, b.y + lerp(LABEL_Y, LABEL_Y_LYING, m.lie) - m.sit * 0.25, b.z);
    }
  });

  return (
    <>
      <group ref={group} visible={false}>
        <Avatar outfit={peer.outfit} eyes={peer.eyes} hat={peer.hat} heart={peer.heart} word={peer.word} name={peer.nickname} motion={motion} />
      </group>
      <sprite ref={tag} material={nameTag} scale={[2, 0.5, 1]} visible={false} />
    </>
  );
}

/** 같은 공간에 실제로 접속해 있는 다른 여행자들. 연결되지 않았으면 아무것도 그리지 않는다. */
export function RemoteTravelers() {
  const peers = useTogether((s) => s.peers);
  return (
    <>
      {peers.slice(0, MAX_VISIBLE_PEERS).map((peer) => (
        <RemoteTraveler key={peer.id} peer={peer} />
      ))}
    </>
  );
}
