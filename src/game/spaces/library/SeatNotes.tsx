"use client";

import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { live, useGame } from "@/game/core/store";
import { peerSpots, shareFocus, useTogether } from "@/game/core/together";
import { LIBRARY_SEAT_IDS, seatNoteLines } from "./seats";
import { studyTimer } from "./study";

/**
 * 17차(지시 10-3·10-6): 도서관에서 앉아 있는 여행자의 머리 위에 착석 시간과 몰입 상태를 작게 띄운다.
 *   착석 12분            ← 앉은 뒤 흐른 시간
 *   몰입 08분 / 잠시 쉬는 중 ← 몰입하기를 시작한 뒤 흐른 시간, 또는 잠시 쉬는 중(몰입하지 않으면 이 줄은 없다)
 * 나의 것은 이 기기의 시각으로, 함께 있는 여행자의 것은 함께 걷기(Presence)로 받은 "앉은 때·몰입 시작·쉬기 시작"으로 센다.
 * 순위나 점수, 영구 기록은 만들지 않는다(16차까지의 내 몰입 기록만 이 기기에 남는다). 실제로 공부하는지는 살피지 않는다.
 */

const LIBRARY_SEATS = new Set(LIBRARY_SEAT_IDS);
/** 머리 위 표시의 너비(거리와 상관없는 화면 크기. 화면 높이의 약 13%). */
const NOTE_WIDTH = 0.12;

/** 앉은 때(이 기기). */
let mySeatedAt: number | null = null;
/** 몰입을 시작한 때(쉬었던 시간을 뺀 값)와 잠시 쉬기 시작한 때. */
let myFocusAt: number | null = null;
let myBreakAt: number | null = null;

useGame.subscribe((state, prev) => {
  if (state.seatedId === prev.seatedId) return;
  mySeatedAt = state.seatedId && LIBRARY_SEATS.has(state.seatedId) ? Date.now() : null;
});

/** 몰입 타이머가 바뀌면 필기 모습과, 함께 있는 여행자에게 보낼 몰입 상태를 고친다. */
studyTimer.subscribe((state, prev) => {
  if (state.status === prev.status) return;
  if (state.status === "running") {
    myFocusAt = Date.now() - state.elapsed * 1000;
    myBreakAt = null;
    live.studyProp = "pencil";
  } else if (state.status === "paused") {
    myBreakAt = Date.now();
    live.studyProp = null;
  } else {
    myFocusAt = null;
    myBreakAt = null;
    live.studyProp = null;
  }
  shareFocus(myFocusAt, myBreakAt);
});

function draw(lines: string[]): THREE.CanvasTexture | null {
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 64 + 52 * lines.length;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const family = getComputedStyle(document.body).fontFamily || "sans-serif";
  ctx.fillStyle = "rgba(52, 84, 67, 0.88)";
  ctx.beginPath();
  ctx.roundRect(8, 8, 304, canvas.height - 16, 30);
  ctx.fill();
  ctx.fillStyle = "#F4F0E7";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  lines.forEach((line, i) => {
    ctx.font = `${i === 0 ? 500 : 600} ${i === 0 ? 36 : 40}px ${family}`;
    ctx.fillText(line, 160, 40 + 52 * i + 6, 280);
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

/** 한 사람의 머리 위 표시. 글이 바뀔 때(1분에 한 번쯤)만 그림을 다시 그린다. */
function Note({ read }: { read: (out: THREE.Vector3) => string[] | null }) {
  const sprite = useRef<THREE.Sprite>(null);
  const state = useRef({ text: "", at: new THREE.Vector3() });
  useEffect(() => {
    const s = sprite.current;
    return () => (s?.material as THREE.SpriteMaterial | undefined)?.map?.dispose();
  }, []);
  useFrame(() => {
    const s = sprite.current;
    if (!s) return;
    const material = s.material as THREE.SpriteMaterial;
    const lines = read(state.current.at);
    if (!lines) {
      s.visible = false;
      return;
    }
    const text = lines.join("\n");
    if (text !== state.current.text) {
      state.current.text = text;
      material.map?.dispose();
      material.map = draw(lines);
      material.needsUpdate = true;
      const img = material.map?.image as HTMLCanvasElement | undefined;
      // 화면에서 늘 같은 작은 크기(가까운 어깨 너머 구도에서도 창밖을 가리지 않고, 멀리 앉은 여행자의 것도 읽힌다).
      if (img) s.scale.set(NOTE_WIDTH, (NOTE_WIDTH * img.height) / img.width, 1);
    }
    s.visible = true;
    s.position.copy(state.current.at);
  });
  return (
    <sprite ref={sprite} visible={false} renderOrder={6}>
      <spriteMaterial transparent depthWrite={false} depthTest={false} fog={false} sizeAttenuation={false} />
    </sprite>
  );
}

/** 나의 표시: 앉은 자리의 머리 위(이름표가 없으므로 머리 바로 위). */
function MyNote() {
  return (
    <Note
      read={(out) => {
        const lines = seatNoteLines(Date.now(), mySeatedAt, myFocusAt, myBreakAt);
        if (lines) out.set(live.playerX, live.playerY + 2.05, live.playerZ);
        return lines;
      }}
    />
  );
}

/** 함께 있는 여행자의 표시: 이름표 위. 도서관 의자에 앉아 있을 때만. */
function PeerNote({ id }: { id: string }) {
  return (
    <Note
      read={(out) => {
        const p = useTogether.getState().peers.find((q) => q.id === id);
        const spot = peerSpots.get(id);
        if (!p) return null;
        if (!spot || !p.seat || !LIBRARY_SEATS.has(p.seat) || spot.pose !== "sit") return null;
        out.set(spot.x, spot.y + 2.55, spot.z);
        return seatNoteLines(Date.now(), p.seatAt || null, p.focusAt, p.breakAt);
      }}
    />
  );
}

export function SeatNotes() {
  const peers = useTogether((s) => s.peers);
  return (
    <>
      <MyNote />
      {peers.map((peer) => (
        <PeerNote key={peer.id} id={peer.id} />
      ))}
    </>
  );
}
