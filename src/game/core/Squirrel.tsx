"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useJournal } from "@/lib/journal";
import { NAMSAN_SPACE_IDS } from "@/lib/traveler";
import { prefersReducedMotion } from "@/lib/webgl";
import { clamp, damp, lerp, wrapAngle } from "./math";
import { BUBBLE_BOTTOM_PX, BUBBLE_FONT_PX, BUBBLE_TEXT_PX, drawBubble } from "./npc/bubble";
import { crumbGeometry, SQ, squirrelGeometries, squirrelMarks, squirrelMaterials, type SquirrelMark } from "./npc/squirrelModel";
import { BUBBLE_SECONDS, callSquirrel, closeSquirrelTalk, hasGreeted, openSquirrelTalk, SQUIRREL_LINES, useSquirrel } from "./squirrelState";
import { live, useGame } from "./store";
import type { SpaceId, SpaceRuntime } from "./types";

/** 이 거리 안으로 여행자가 처음 들어오면 한 번 다가간다(공간이 따로 정하지 않았을 때). */
const NOTICE = 7.5;
/** 다가가서 멈추는 거리. */
const STOP = 1.9;
/** 이만큼 가까우면 여행자가 날다람쥐를 부를 수 있다(공간이 따로 정하지 않았을 때). */
const REACH = 2.6;
/** 이야기하다가 이만큼 멀어지면 대화를 접고 제자리로 돌아간다. */
const LEAVE = 7;
const SPEED = 3.4;
/** 작은 여행자 곁에서 잘 보이도록 키운 크기. */
const SIZE = 1.3;

/** cheerGo: 한마디 건네러 날아가는 중, cheer: 곁에서 지켜보는 중. */
type Mode = "home" | "approach" | "talk" | "return" | "cheerGo" | "cheer";
/** 말풍선이 떠 있는 시간(초). */
const BUBBLE_FOR = BUBBLE_SECONDS;
/** 돌을 올렸을 때 고개를 끄덕이는 시간(초). */
const NOD_FOR = 1.4;

/** 말풍선의 꼬리 끝 높이(날다람쥐 기준, 크기를 곱하기 전). 귀 끝(약 0.64) 바로 위. */
const BUBBLE_TIP = 0.74;
/** 말풍선 꼬리 끝의 화면 위치를 잴 때 쓰는 자리(매 프레임 새로 만들지 않는다). */
const bubbleAt = new THREE.Vector3();
/** 18차: 꼬리의 각도(쉬며 앉음 / 엎드려 잠 / 날기). 잘 때는 꼬리를 등에 덮고, 날 때는 뒤로 곧게 뻗어 방향을 잡는다. */
const TAIL_SIT = -0.1;
/**
 * 잘 때는 꼬리를 엉덩이 너머로 내려 몸 옆에 둥글게 감는다(고양이가 꼬리를 감고 자듯).
 * 엎드린 몸(앞으로 1.32 눕힘) 기준으로 꼬리가 옆·아래·앞을 향하도록 잰 각도다(x: 앞뒤로 젖힘, z: 옆으로 돌림).
 */
const TAIL_SLEEP = 1.13;
const TAIL_CURL = -0.66;
const TAIL_TIP_SLEEP = 0.25;
const TAIL_TIP_CURL = -0.7;
const TAIL_GLIDE = -2.85;
/** 앉아 있을 때 꼬리를 한쪽으로 살짝 기울인다. 앞에서 보아도 몸 뒤로 보송한 꼬리가 비어져 나온다. */
const TAIL_LEAN = 0.24;
/** 기분 좋은 한마디(웃는 눈). 숲을 지키는 이야기(무단투기·흡연·밤주먹)는 단호한 얼굴이라 여기에 넣지 않는다. */
const GUARDIAN_LINES: readonly string[] = [SQUIRREL_LINES.litter, SQUIRREL_LINES.smoking, SQUIRREL_LINES.fist];

/** 제자리에서 쉬는 동안의 작은 움직임: 앉아 있기, 둘러보기, 부스러기로 가기, 주워 먹기, 돌아오기. */
type Idle = "rest" | "look" | "go" | "eat" | "back";
/** 부스러기를 찾으러 종종걸음으로 가는 빠르기. */
const HOP_SPEED = 0.85;

/**
 * 날다람쥐 한 마리(남산골 밤주먹). 기본 도형으로만 만든다(모양은 npc/squirrelModel.ts).
 * 쉴 때는 제자리에 엎드려 자거나 앉아 있고, 움직일 때는 앞뒤 다리 사이의 날개막을 펴고 미끄러지듯 난다.
 * 18차 디자인 보완: 표정(자는 눈, 깜빡임, 웃는 눈, 말할 때 벌어지는 입, 숲을 지키는 이야기의 단호한 눈썹)과
 * 귀 털기, 두 마디로 흔들리는 꼬리, 가끔 제자리 콩 뛰기, 가까이 온 여행자를 바라보는 고개, 말할 때의 끄덕임을 더했다.
 * 모든 움직임은 이 기기 안에서 계산한다. 서버로 보내는 것이 없으므로 다른 여행자에게는 보이지 않는다.
 */
export function Squirrel({ runtime, spaceId }: { runtime: SpaceRuntime; spaceId: SpaceId }) {
  const home = runtime.squirrel;
  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const wings = useRef<THREE.Group>(null);
  const eyes = useRef<THREE.Group>(null);
  const tail = useRef<THREE.Group>(null);
  /** 18차 디자인 보완: 머리·귀·감은 눈·눈썹·입·꼬리 끝. 표정과 몸짓을 따로 움직인다. */
  const head = useRef<THREE.Group>(null);
  const earL = useRef<THREE.Group>(null);
  const earR = useRef<THREE.Group>(null);
  const eyesShut = useRef<THREE.Mesh>(null);
  const eyesHappy = useRef<THREE.Mesh>(null);
  const browL = useRef<THREE.Group>(null);
  const browR = useRef<THREE.Group>(null);
  const mouth = useRef<THREE.Group>(null);
  const mouthShut = useRef<THREE.Mesh>(null);
  const cheeks = useRef<THREE.Group>(null);
  const markRef = useRef<THREE.Sprite>(null);
  const tailTip = useRef<THREE.Group>(null);
  /** 18차: 앞발(밤주먹). 숲을 지키는 이야기를 할 때 두 주먹을 들어 올려 콩콩 내지른다. */
  const pawL = useRef<THREE.Group>(null);
  const pawR = useRef<THREE.Group>(null);
  /** 주먹을 든 정도(0~1)와 꼬리를 탁 튕길 때를 재는 값. 매 프레임 바뀌므로 React 상태에 넣지 않는다. */
  const fist = useRef({ amount: 0, flickAt: 4 });
  /**
   * 표정과 작은 몸짓의 박자(매 프레임 바뀌므로 React 상태가 아니다).
   * blinkAt: 다음 깜빡임, earAt: 다음 귀 털기, hopAt: 다음 제자리 콩 뛰기, lineAt: 지금 한마디를 시작한 때.
   */
  const face = useRef({
    blinkAt: 2.2,
    blinkStart: -10,
    earAt: 3.5,
    earStart: -10,
    earSide: 1,
    hopAt: 9,
    hopStart: -10,
    lineKey: "",
    lineAt: -10,
    headYaw: 0,
    headTilt: 0,
    squint: 0,
    brow: 0,
    mouth: 0.18,
    /** 2026-12-03 리디자인: 지금 표정(평상시·신남·투덜·든든), 바뀐 때, 투덜이 끝난 때, 든든의 정도, 머리 위 표시의 투명도. */
    expr: "calm" as "calm" | SquirrelMark,
    exprAt: -10,
    grumpyEnd: -10,
    proud: 0,
    markFade: 0,
  });
  const geo = useMemo(() => squirrelGeometries(), []);
  const mat = useMemo(() => squirrelMaterials(), []);
  const markTex = useMemo(() => squirrelMarks(), []);
  const s = useRef({
    mode: "home" as Mode,
    x: home?.x ?? 0,
    y: 0,
    z: home?.z ?? 0,
    heading: home?.heading ?? 0,
    /** 0 = 쉬는 자세, 1 = 나는 자세. */
    glide: 0,
    /** 0 = 자는 중, 1 = 깨어 앉음. */
    awake: 0,
    /** 공간에 들어온 뒤 흐른 시간. 들어서자마자 달려들지 않게 한다. */
    age: 0,
    /** 한 번 나는 거리(출발할 때 잰다). 높이의 포물선에 쓴다. */
    span: 1,
    near: false,
    idle: "rest" as Idle,
    /** 지금의 작은 움직임을 시작한 뒤 흐른 시간과, 다음 움직임까지 기다릴 시간. */
    idleFor: 0,
    idleNext: 5,
    crumb: 0,
    /** 0 = 몸을 세움, 1 = 고개를 숙여 주워 먹는 중. */
    nibble: 0,
    /** 마지막으로 반응한 한마디의 번호. */
    cheerKey: 0,
    /** 말풍선을 띄운 뒤 흐른 시간. BUBBLE_FOR 를 넘으면 사라진다. */
    bubbleFor: BUBBLE_FOR,
    /** 고개를 끄덕이기 시작한 뒤 흐른 시간. */
    nodFor: NOD_FOR,
    /** 날아오는 동안 받은 한마디가 있다(닿으면 말한다). */
    pending: false,
  });
  const bubble = useRef<THREE.Sprite>(null);
  const cheerText = useSquirrel((state) => state.bubbleText);
  const touch = useGame((state) => state.touch);
  const dpr = useThree((state) => state.viewport.dpr);
  const textPx = touch ? BUBBLE_TEXT_PX.touch : BUBBLE_TEXT_PX.pc;
  // 18h: 화면에 보일 크기(글자 textPx × 화소 배율) 그대로 그린다. 줄여 보이며 글자가 흐려지지 않게.
  // 꼬리의 가로 자리(0.5 = 가운데). 날다람쥐가 화면 가장자리에 있으면 말풍선을 안쪽으로 밀고 꼬리만 날다람쥐 쪽에 둔다(아래 useFrame).
  const [tailAt, setTailAt] = useState(0.5);
  const tailRef = useRef(0.5);
  const bubbleImage = useMemo(
    () => (cheerText ? drawBubble(cheerText, (textPx * Math.min(dpr || 1, 3)) / BUBBLE_FONT_PX, tailAt) : null),
    [cheerText, textPx, dpr, tailAt],
  );
  // 18h(지시 10): 말풍선은 화면에서 늘 같은 크기로 그린다(sizeAttenuation 끔). 글자가 PC 16px, 휴대전화 14px 로 보이게
  // 그림 전체를 줄이고, 꼬리 끝(그림 아래 여백 바로 위)이 날다람쥐의 귀 위에 오게 기준점을 옮긴다.
  // 예전에는 세계 크기(한 줄 0.64, 휴대전화 0.78)라 카메라가 가까운 돌탑 앞에서 말풍선이 화면의 주인공이 되었다.
  const bubbleCenter = useMemo(() => new THREE.Vector2(bubbleImage?.tailAt ?? 0.5, bubbleImage ? BUBBLE_BOTTOM_PX / bubbleImage.heightPx : 0), [bubbleImage]);
  useEffect(() => () => bubbleImage?.map.dispose(), [bubbleImage]);
  // 움직임을 줄여 달라고 한 기기에서는 가만히 앉아만 있는다.
  const reducedMotion = useMemo(() => prefersReducedMotion(), []);
  const crumbs = useMemo(
    () =>
      (home?.crumbs ?? []).flatMap((c, i) =>
        // 한 자리에 서너 알씩 흩어 둔다.
        [0, 1, 2, 3].slice(0, 3 + (i % 2)).map((k) => {
          const x = c.x + Math.cos(i * 2.3 + k * 1.9) * 0.09 * (k + 1) * 0.5;
          const z = c.z + Math.sin(i * 1.7 + k * 2.4) * 0.09 * (k + 1) * 0.5;
          return { x, z, y: runtime.heightAt(x, z) + 0.02, size: 0.03 + ((i + k) % 3) * 0.008 };
        }),
      ),
    [home, runtime],
  );
  // 18차: 부스러기를 한 덩어리로 그린다(알갱이마다 그리기 호출을 쓰지 않는다).
  const crumbGeo = useMemo(() => crumbGeometry(crumbs), [crumbs]);
  useEffect(() => () => crumbGeo?.dispose(), [crumbGeo]);

  useEffect(() => {
    if (!home) return;
    useSquirrel.setState((state) => ({ count: state.count + 1, spaceId, open: false, near: false, called: false, attend: null, cheer: null }));
    return () => {
      useSquirrel.setState((state) => ({ count: Math.max(0, state.count - 1), open: false, near: false, called: false }));
    };
  }, [home, spaceId]);

  useFrame(({ clock, camera, size }, rawDt) => {
    if (!home || !root.current) return;
    const dt = Math.min(rawDt, 0.05);
    const t = clock.elapsedTime;
    const me = s.current;
    const game = useGame.getState();
    const talk = useSquirrel.getState();
    me.age += dt;

    const homeY = home.y ?? runtime.heightAt(home.x, home.z);
    const px = live.playerX;
    const pz = live.playerZ;
    const toHome = Math.hypot(px - home.x, pz - home.z);
    const toMe = Math.hypot(px - me.x, pz - me.z);
    const free = game.phase === "playing" && !game.activity && !game.overlay && !game.menuOpen && !game.sign && !game.uiHidden;

    const context = () => {
      const journal = useJournal.getState();
      return { visitedAll: NAMSAN_SPACE_IDS.every((id) => journal.visited.includes(id)), wearingDonkatsu: game.profile.hat === "donkatsu" };
    };

    /** 목표 지점으로 난다. 닿으면 true. */
    const flyTo = (tx: number, tz: number, groundFrom: number, groundTo: number): boolean => {
      const dx = tx - me.x;
      const dz = tz - me.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.12) return true;
      // 먼 길은 조금 더 빨리 난다(전망대의 정자에서 광장까지).
      const step = Math.min(dist, Math.max(SPEED, me.span / 2.6) * dt);
      me.x += (dx / dist) * step;
      me.z += (dz / dist) * step;
      me.heading = Math.atan2(dx, dz);
      // 남은 거리로 포물선을 그린다: 가운데에서 가장 높다.
      const k = Math.min(1, dist / Math.max(me.span, 0.001));
      me.y = lerp(groundTo, groundFrom, k) + Math.sin(k * Math.PI) * Math.min(1.1, 0.35 + me.span * 0.12);
      return false;
    };

    // 16차: 돌탑을 쓰는 동안 곁에 머문다(attend). 17차: 돌탑 곁이 제자리라 날아가지 않고, 그 자리에서 돌탑을 바라본다.
    // 제자리가 돌탑과 먼 공간(정해 둔 곳이 없음)에서만 예전처럼 한 번 날아간다.
    const attend = talk.attend;
    const cheer = talk.cheer;
    const flyingNow = me.mode === "approach" || me.mode === "return" || me.mode === "cheerGo";
    if (cheer && cheer.key !== me.cheerKey) {
      me.cheerKey = cheer.key;
      if (!flyingNow) {
        // 곁에 있다(쉬는 중, 이야기 중, 지켜보는 중): 고개를 끄덕이고 말풍선을 띄운다. 빠르게 여러 번 올려도 말풍선은 하나이고,
        // 떠 있는 동안이면 처음부터 다시 나타나지 않고 이어서 보인다(깜박이거나 겹치지 않게).
        me.bubbleFor = me.bubbleFor < BUBBLE_FOR ? Math.min(me.bubbleFor, 0.25) : 0;
        me.nodFor = 0;
      } else {
        // 날아오는 중이면 닿은 뒤에 말한다.
        me.pending = true;
      }
    }
    if (attend && me.mode === "home") {
      const far = Math.hypot(attend.lookX - home.x, attend.lookZ - home.z) > 6;
      if (far) {
        me.mode = "cheerGo";
        me.span = Math.max(0.5, Math.hypot(attend.x - me.x, attend.z - me.z));
      } else {
        // 하던 작은 움직임(부스러기 줍기)을 멈추고 그 자리에서 돌탑 쪽으로 몸을 돌린다.
        me.mode = "cheer";
        me.nibble = 0;
      }
    }

    if (me.mode === "cheerGo") {
      if (!attend || game.phase !== "playing") {
        me.mode = "return";
        me.pending = false;
        me.span = Math.max(0.5, Math.hypot(home.x - me.x, home.z - me.z));
      } else if (flyTo(attend.x, attend.z, runtime.heightAt(me.x, me.z), runtime.heightAt(attend.x, attend.z))) {
        me.y = runtime.heightAt(me.x, me.z);
        me.mode = "cheer";
        me.bubbleFor = me.pending ? 0 : BUBBLE_FOR;
        me.nodFor = me.pending ? 0 : NOD_FOR;
        me.pending = false;
      }
    } else if (me.mode === "cheer") {
      // 돌탑을 바라보며 곁에서 지켜본다. 돌을 올리면 고개를 끄덕인다. 돌탑을 떠나면(창이 사라지면) 쉬던 모습으로 돌아간다.
      me.y = home.y !== undefined && Math.hypot(home.x - me.x, home.z - me.z) < 0.3 ? homeY : runtime.heightAt(me.x, me.z);
      if (attend) me.heading += wrapAngle(Math.atan2(attend.lookX - me.x, attend.lookZ - me.z) - me.heading) * damp(8, dt);
      me.bubbleFor += dt;
      me.nodFor += dt;
      // 17차: 돌탑 곁(제자리)에서 지켜보는 중에도 말을 걸 수 있고, 처음 만난 여행자에게는 튜토리얼을 들려준다.
      if (talk.called || (free && !hasGreeted() && me.age > 2.5 && toMe < (home.range ?? NOTICE))) {
        me.mode = "talk";
        if (talk.called) useSquirrel.setState({ called: false });
        openSquirrelTalk(spaceId, context());
      } else if (!attend || toMe > LEAVE || game.phase !== "playing") {
        const away = Math.hypot(home.x - me.x, home.z - me.z);
        if (away > 1.2) {
          me.mode = "return";
          me.span = Math.max(0.5, away);
        } else {
          // 제자리 곁이다: 날지 않고 종종걸음으로 제자리에 돌아가 쉰다.
          me.mode = "home";
          me.idle = "back";
          me.idleFor = 0;
        }
        me.bubbleFor = BUBBLE_FOR;
      }
    } else if (me.mode === "home") {
      const spots = reducedMotion ? [] : (home.crumbs ?? []);
      let nibbling = false;
      if (spots.length === 0) {
        me.x = home.x;
        me.z = home.z;
        me.y = homeY;
        me.heading += wrapAngle(home.heading - me.heading) * damp(6, dt);
      } else {
        // 벤치 곁에서 쉬는 모습: 앉아 있다가 가끔 둘러보고, 가끔 떨어진 부스러기를 찾아가 주워 먹고 돌아온다.
        me.idleFor += dt;
        /** 종종걸음으로 한 자리까지 간다. 닿으면 true. */
        const hopTo = (tx: number, tz: number): boolean => {
          const dx = tx - me.x;
          const dz = tz - me.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.06) return true;
          const step = Math.min(dist, HOP_SPEED * dt);
          me.x += (dx / dist) * step;
          me.z += (dz / dist) * step;
          me.heading += wrapAngle(Math.atan2(dx, dz) - me.heading) * damp(10, dt);
          me.y = runtime.heightAt(me.x, me.z) + Math.abs(Math.sin(t * 11)) * 0.06;
          return false;
        };
        if (me.idle === "rest") {
          me.x = home.x;
          me.z = home.z;
          me.y = homeY;
          me.heading += wrapAngle(home.heading - me.heading) * damp(6, dt);
          if (me.idleFor > me.idleNext) {
            // 둘러보기와 부스러기 찾기를 번갈아 한다.
            me.idle = me.crumb % 2 === 0 ? "look" : "go";
            me.idleFor = 0;
            if (me.idle === "look") me.crumb++;
          }
        } else if (me.idle === "look") {
          // 고개를 돌리듯 몸을 좌우로 천천히 돌려 주변을 살핀다.
          const sway = Math.sin(me.idleFor * 1.9) * 0.75;
          me.heading += wrapAngle(home.heading + sway - me.heading) * damp(5, dt);
          if (me.idleFor > 3.3) {
            me.idle = "rest";
            me.idleFor = 0;
            // 첫 바퀴는 늘 같은 박자로(들어선 뒤 12초쯤 처음 주워 먹는다), 그 뒤로는 조금씩 다르게.
            me.idleNext = me.crumb < 2 ? 3 : 2.5 + Math.random() * 3;
          }
        } else if (me.idle === "go") {
          const c = spots[Math.floor(me.crumb / 2) % spots.length];
          // 부스러기 바로 앞에서 멈춘다(고개를 숙이면 입이 부스러기에 닿는 거리).
          const dx = c.x - me.x;
          const dz = c.z - me.z;
          const l = Math.hypot(dx, dz) || 1;
          if (l < 0.3 || hopTo(c.x - (dx / l) * 0.24, c.z - (dz / l) * 0.24)) {
            me.y = runtime.heightAt(me.x, me.z);
            me.idle = "eat";
            me.idleFor = 0;
          }
        } else if (me.idle === "eat") {
          nibbling = true;
          if (me.idleFor > 3.2) {
            me.idle = "back";
            me.idleFor = 0;
            me.crumb++;
          }
        } else if (hopTo(home.x, home.z)) {
          me.idle = "rest";
          me.idleFor = 0;
          me.idleNext = 5 + Math.random() * 5;
        }
      }
      me.nibble = lerp(me.nibble, nibbling ? 1 : 0, damp(7, dt));
      // 17차: 먼저 다가가는 것은 이 기기에서 처음 만날 때(튜토리얼) 한 번뿐이다.
      const firstMeeting = free && !hasGreeted() && me.age > 2.5 && toHome < (home.range ?? NOTICE);
      if (talk.called || firstMeeting) {
        // 말을 건 여행자는 곁에 와 있다(말을 걸 수 있는 거리). 그 자리에서 이야기한다(날아가지 않는다).
        if (Math.min(toHome, toMe) <= Math.max(STOP + 1.2, home.callRange ?? REACH)) {
          // 이미 곁에 있다. 제자리에서 깨어나 이야기한다.
          me.mode = "talk";
          openSquirrelTalk(spaceId, context());
        } else {
          me.mode = "approach";
          me.span = Math.max(0.5, toHome - STOP);
          if (talk.called) useSquirrel.setState({ called: false });
        }
      }
    } else if (me.mode === "approach") {
      // 여행자 앞, 걸어오는 쪽에서 조금 떨어진 자리로 간다.
      const dx = me.x - px;
      const dz = me.z - pz;
      const l = Math.hypot(dx, dz) || 1;
      const tx = px + (dx / l) * STOP;
      const tz = pz + (dz / l) * STOP;
      const arrived = flyTo(tx, tz, homeY, runtime.heightAt(tx, tz));
      if (!free) {
        // 여행자가 다른 일을 시작했다. 말을 걸지 않고 돌아간다.
        me.mode = "return";
        me.span = Math.max(0.5, Math.hypot(home.x - me.x, home.z - me.z));
      } else if (arrived) {
        me.y = runtime.heightAt(me.x, me.z);
        me.mode = "talk";
        openSquirrelTalk(spaceId, context());
      }
    } else if (me.mode === "talk") {
      me.heading += wrapAngle(Math.atan2(px - me.x, pz - me.z) - me.heading) * damp(8, dt);
      if (!talk.open || toMe > LEAVE) {
        closeSquirrelTalk();
        me.mode = "return";
        me.span = Math.max(0.5, Math.hypot(home.x - me.x, home.z - me.z));
      }
    } else {
      const from = runtime.heightAt(me.x, me.z);
      if (flyTo(home.x, home.z, from, homeY) || me.span <= 0.5) {
        me.mode = "home";
        me.idle = "rest";
        me.idleFor = 0;
        me.idleNext = 6;
      }
    }
    if (me.mode !== "home") me.nibble = lerp(me.nibble, 0, damp(9, dt));
    if (me.mode !== "cheer") {
      me.bubbleFor += dt;
      me.nodFor += dt;
    }

    // 부를 수 있는 거리에 있을 때에만 "이야기하기" 버튼이 뜬다. 값이 바뀔 때에만 알린다.
    // 자동 점검에서만: 날다람쥐가 지금 어디에서 무엇을 하는지(돌탑 곁에 왔다가 돌아가는지 확인한다).
    if (navigator.webdriver) (window as unknown as { __squirrelAt?: object }).__squirrelAt = { x: me.x, z: me.z, mode: me.mode };
    // 17차: 말을 걸 수 있는 거리는 날다람쥐가 지금 있는 곳에서 잰다(걸어서 닿을 수 있는 곳에만 둔다).
    const near = free && !talk.open && !talk.called && (me.mode === "home" || me.mode === "cheer") && hasGreeted() && toMe < (home.callRange ?? REACH);
    if (near !== me.near) {
      me.near = near;
      useSquirrel.setState({ near });
    }

    const flying = me.mode === "approach" || me.mode === "return" || me.mode === "cheerGo";
    me.glide = lerp(me.glide, flying ? 1 : 0, damp(7, dt));
    const wantAwake = me.mode !== "home" || home.rest !== "sleep" ? 1 : 0;
    me.awake = lerp(me.awake, wantAwake, damp(4, dt));

    root.current.position.set(me.x, me.y, me.z);
    root.current.rotation.y = me.heading;

    // 18차(디자인 고도화): 숲을 지키는 이야기(무단투기·흡연·밤주먹)가 대화 창에 떠 있는 동안 두 주먹을 들어 콩콩 내지른다.
    // 귀여운 겉모습과 정의감 사이의 반전(18차 정정 3). 여행자를 향한 몸짓이 아니라, 남산을 해치는 일에 대한 다짐이다.
    const f = fist.current;
    const line = talk.open && talk.view === "talk" ? talk.lines[talk.index] : null;
    const guarding = line === SQUIRREL_LINES.litter || line === SQUIRREL_LINES.smoking || line === SQUIRREL_LINES.fist;
    f.amount = lerp(f.amount, guarding && !flying ? 1 : 0, damp(8, dt));

    // ---- 표정: 지금의 상태(깨어남, 대화 창, 지금의 한마디, 응원)에서 정한다. ----
    const fc = face.current;
    const lineKey = talk.open ? `${talk.view}:${talk.index}:${talk.lines[talk.index] ?? ""}` : "";
    if (lineKey !== fc.lineKey) {
      fc.lineKey = lineKey;
      if (lineKey) fc.lineAt = t;
    }
    const bubbleShown = !flying && me.bubbleFor < BUBBLE_FOR;
    const fromBubble = bubbleShown && me.bubbleFor < 1.4;
    /** 지금 말하고 있는 한마디를 시작한 뒤 흐른 시간(대화 창의 새 줄, 또는 머리 위 말풍선). */
    const speakT = fromBubble ? me.bubbleFor : t - fc.lineAt;
    const speaking = fromBubble || (lineKey !== "" && speakT < 1.5);
    const guardianLine = line !== null && GUARDIAN_LINES.includes(line);
    // 웃는 눈(∩): 새 한마디를 건네는 첫 순간과, 돌탑에 돌을 올려 끄덕이는 동안. 숲을 지키는 이야기에서는 웃지 않는다.
    const happy = !guardianLine && f.amount < 0.3 && ((lineKey !== "" && speakT < 1.1) || (bubbleShown && me.bubbleFor < 1.2) || (!flying && me.nodFor < NOD_FOR));
    // 2026-12-03 리디자인의 표정(지시서, 연결표는 docs/CHARACTER_REDESIGN.md 3절):
    // 신남 = 새 한마디·말풍선·돌탑 끄덕임(happy) 또는 다가와 인사할 때, 투덜 = 무단투기·흡연 대사, 든든 = 돌탑 응원 중이거나 투덜이 끝난 뒤 몇 초.
    const grumpy = guardianLine && !flying;
    if (fc.expr === "grumpy" && !grumpy) fc.grumpyEnd = t;
    const excited = !grumpy && (happy || (me.mode === "approach" && !flying && toMe < 3));
    const proudNow = !grumpy && !excited && me.awake > 0.8 && (me.mode === "cheer" || t - fc.grumpyEnd < 3.5);
    const expr = grumpy ? "grumpy" : excited ? "excited" : proudNow ? "proud" : "calm";
    if (expr !== fc.expr) {
      fc.expr = expr;
      fc.exprAt = t;
    }
    fc.proud = lerp(fc.proud, expr === "proud" ? 1 : 0, damp(6, dt));
    if (!reducedMotion && t > fc.blinkAt) {
      fc.blinkStart = t;
      fc.blinkAt = t + 3 + Math.random() * 2;
    }
    const sinceBlink = t - fc.blinkStart;
    const blink = sinceBlink >= 0 && sinceBlink < 0.16 ? Math.sin((sinceBlink / 0.16) * Math.PI) : 0;
    fc.squint = lerp(fc.squint, happy ? 1 : 0, damp(happy ? 16 : 7, dt));
    fc.brow = lerp(fc.brow, guardianLine && !flying ? 1 : 0, damp(9, dt));
    // 눈을 뜬 정도: 잠에서 깨어난 만큼, 깜빡임과 웃는 눈만큼 감고, 단호할 때는 조금 가늘게.
    const wake = clamp((me.awake - 0.25) / 0.6, 0, 1);
    const open = wake * (1 - blink) * (1 - fc.squint) * (1 - 0.22 * fc.brow);
    if (eyes.current) {
      const small = 1 - 0.3 * fc.proud;
      eyes.current.scale.set(small, Math.max(0.06, open) * small, 1);
      eyes.current.visible = open > 0.2;
    }
    if (eyesShut.current) eyesShut.current.visible = open <= 0.2 && fc.squint < 0.5;
    if (eyesHappy.current) eyesHappy.current.visible = open <= 0.2 && fc.squint >= 0.5;
    for (const [brow, side] of [
      [browL.current, -1],
      [browR.current, 1],
    ] as const) {
      if (!brow) continue;
      // 안쪽 끝을 내린 짧은 눈썹. 평소에는 접혀 있어 보이지 않는다.
      brow.visible = fc.brow > 0.01;
      brow.scale.setScalar(Math.max(0.001, fc.brow));
      brow.rotation.z = side * 0.48 * fc.brow;
      brow.position.y = SQ.brow[1] - 0.008 * fc.brow;
    }
    // 입: 말할 때는 오물오물 벌어지고, 주먹을 내지를 때는 "얍" 하고 벌린다. 잘 때와 평소에는 작게 다문다.
    let mouthOpen = 0.18;
    if (speaking) mouthOpen = reducedMotion ? 0.6 : 0.28 + 0.72 * Math.abs(Math.sin(speakT * 12.5));
    if (f.amount > 0.05) mouthOpen = Math.max(mouthOpen, lerp(0.18, reducedMotion ? 0.7 : 0.45 + 0.55 * Math.max(0, Math.sin(t * 9 + 0.6)), f.amount));
    if (expr === "excited") mouthOpen = Math.max(mouthOpen, 0.95);
    if (me.awake < 0.5) mouthOpen = 0.12;
    fc.mouth = lerp(fc.mouth, mouthOpen, damp(20, dt));
    const opened = fc.mouth > 0.3;
    if (mouth.current) {
      mouth.current.visible = opened;
      mouth.current.scale.y = Math.max(0.05, fc.mouth);
    }
    if (mouthShut.current) mouthShut.current.visible = !opened;
    // 투덜: 볼이 부푼다.
    if (cheeks.current) cheeks.current.scale.set(1 + 0.09 * fc.brow, 1 + 0.05 * fc.brow, 1 + 0.07 * fc.brow);
    // 머리 위 표시: 신남·투덜·든든일 때만, 날거나 잘 때는 없다.
    const mark = markRef.current;
    if (mark && markTex) {
      const want = expr !== "calm" && !flying && me.awake > 0.8 ? 1 : 0;
      fc.markFade = lerp(fc.markFade, want, damp(want ? 10 : 6, dt));
      mark.visible = fc.markFade > 0.02;
      if (expr !== "calm") {
        const m = mark.material as THREE.SpriteMaterial;
        if (m.map !== markTex[expr]) {
          m.map = markTex[expr];
          m.needsUpdate = true;
        }
      }
      (mark.material as THREE.SpriteMaterial).opacity = fc.markFade;
      const pop = reducedMotion ? 0 : Math.max(0, 1 - (t - fc.exprAt) / 0.35) * 0.35;
      mark.scale.setScalar(0.13 * (1 + pop) * Math.max(0.3, fc.markFade));
    }

    // ---- 몸짓 ----
    // 가까이 온 여행자를 고개로 바라본다(쉴 때, 돌탑 곁에서, 이야기할 때). 부스러기를 먹거나 날 때, 잘 때는 하지 않는다.
    const lookable = !reducedMotion && !flying && me.awake > 0.6 && me.nibble < 0.3 && toMe < 4.5 && (me.mode === "home" || me.mode === "cheer" || me.mode === "talk");
    const lookYaw = lookable ? clamp(wrapAngle(Math.atan2(px - me.x, pz - me.z) - me.heading), -0.85, 0.85) : 0;
    fc.headYaw = lerp(fc.headYaw, lookYaw, damp(5, dt));
    // 둘러볼 때와, 메뉴를 열고 여행자의 대답을 기다릴 때는 고개를 갸웃한다.
    const curious = !reducedMotion && ((me.mode === "home" && me.idle === "look") || (talk.open && talk.view === "menu" && speakT > 1.5));
    const sinceExpr = t - fc.exprAt;
    const exprTilt = !reducedMotion && fc.expr !== "calm" && sinceExpr < 0.9 ? Math.sin((sinceExpr / 0.9) * Math.PI) * 0.22 * (fc.expr === "grumpy" ? -1 : 1) : 0;
    fc.headTilt = lerp(fc.headTilt, (curious ? Math.sin(t * 1.6) * 0.16 + 0.08 : 0) + exprTilt, damp(6, dt));
    // 끄덕임: 돌탑에 돌을 올릴 때(1.4초)와 새 한마디를 말할 때.
    const nod = !flying && me.nodFor < NOD_FOR ? Math.max(0, Math.sin(me.nodFor * 9)) * 0.28 : 0;
    const talkNod = speaking && !reducedMotion ? Math.sin(speakT * 8) * 0.08 * (1 - Math.min(1, speakT / 1.5)) : 0;
    const lying = Math.max(1 - me.awake, me.glide);
    if (head.current) {
      // 잘 때와 날 때는 몸이 앞으로 눕는다. 얼굴은 앞을 보도록 고개를 든다(잘 때는 책상에 턱을 괸 정도로).
      head.current.rotation.x = -0.1 * (lookable ? 1 : 0) + nod * 0.9 + talkNod + fc.brow * 0.12 - me.glide * 0.85 - (1 - me.awake) * (1 - me.glide) * 0.85;
      head.current.rotation.y = fc.headYaw;
      head.current.rotation.z = fc.headTilt;
    }
    // 귀: 몇 초에 한 번 한쪽 귀를 털고, 잘 때·날 때·단호할 때는 뒤로 눕힌다.
    if (!reducedMotion && me.awake > 0.8 && t > fc.earAt) {
      fc.earStart = t;
      fc.earSide = Math.random() < 0.5 ? -1 : 1;
      fc.earAt = t + 2 + Math.random() * 5;
    }
    const sinceEar = t - fc.earStart;
    const twitch = sinceEar >= 0 && sinceEar < 0.26 ? Math.sin((sinceEar / 0.26) * Math.PI * 2) : 0;
    for (const [ear, side] of [
      [earL.current, -1],
      [earR.current, 1],
    ] as const) {
      if (!ear) continue;
      ear.rotation.z = -side * 0.32 - (side === fc.earSide ? side * 0.4 * twitch : 0);
      ear.rotation.x = -0.12 - 0.5 * (1 - me.awake) - 0.55 * me.glide - 0.3 * fc.brow + (side === fc.earSide ? 0.15 * Math.abs(twitch) : 0);
    }

    if (body.current) {
      // 잘 때는 앞으로 엎드리고, 날 때는 몸을 눕혀 앞으로 뻗는다.
      // 주워 먹을 때는 몸을 앞으로 숙이고 고개를 잘게 까딱인다. 끄덕임은 고개가 맡고 몸은 조금만 숙인다.
      const bow = Math.max(me.nibble * (0.78 + Math.sin(t * 13) * 0.07), nod * 0.35);
      // 숲을 지키는 이야기: 앞으로 살짝 기울인 다부진 자세로 좌우로 리듬을 탄다.
      body.current.rotation.x = Math.max(lying * 1.32, bow) + f.amount * 0.09 * (1 - lying);
      body.current.rotation.z = reducedMotion ? 0 : Math.sin(t * 4.5) * 0.05 * f.amount;
      // 가끔 제자리에서 콩콩 두 번 뛴다(쉬는 중, 깨어 있을 때만).
      if (!reducedMotion && me.mode === "home" && (me.idle === "rest" || me.idle === "look") && me.awake > 0.9 && t > fc.hopAt) {
        fc.hopStart = t;
        fc.hopAt = t + 7 + Math.random() * 6;
      }
      const sinceHop = t - fc.hopStart;
      const hop = me.mode === "home" && sinceHop >= 0 && sinceHop < 0.6 ? Math.abs(Math.sin((sinceHop / 0.6) * Math.PI * 2)) * 0.035 : 0;
      // 돌탑에 돌을 올리면 기뻐서 통통 튄다.
      const bounce = !reducedMotion && !flying && me.nodFor < NOD_FOR ? Math.abs(Math.sin((me.nodFor / NOD_FOR) * Math.PI * 3)) * 0.045 * (1 - me.nodFor / NOD_FOR) : 0;
      const punch = !reducedMotion ? Math.abs(Math.sin(t * 9)) * 0.03 * f.amount : 0;
      body.current.position.y = lerp(0, 0.1, lying) + hop + bounce + punch;
      const breath = 1 + Math.sin(t * (me.awake < 0.5 ? 1.4 : 2.2)) * (reducedMotion ? 0 : me.awake < 0.5 ? 0.04 : 0.035);
      // 뛰는 동안 몸을 조금 늘이고(공중), 아닐 때는 숨쉬기만.
      body.current.scale.set(1 - (hop + bounce) * 0.6, breath * (1 + (hop + bounce) * 1.4), 1 - (hop + bounce) * 0.6);
    }
    if (wings.current) {
      // 날개막: 날 때만 양옆으로 펴진다. 접혀 있을 때는 그리지 않는다.
      wings.current.scale.x = Math.max(0.001, me.glide);
      wings.current.visible = me.glide > 0.02;
    }
    const pump = reducedMotion ? 0 : Math.max(0, Math.sin(t * 9)) * 0.55 * f.amount;
    for (const [paw, side] of [
      [pawL.current, -1],
      [pawR.current, 1],
    ] as const) {
      if (!paw) continue;
      // 평소에는 가슴 앞에 모은 작은 주먹. 주먹을 들면 앞으로 치켜들고, 양쪽이 번갈아 내지른다.
      // 날 때는 두 팔을 양옆으로 벌려 날개막을 편다.
      const alt = side < 0 ? pump : reducedMotion ? 0 : Math.max(0, Math.sin(t * 9 + Math.PI)) * 0.55 * f.amount;
      // 주먹을 들 때는 양 주먹을 얼굴 양옆으로 벌려(권투의 가드처럼) 단호한 얼굴이 가려지지 않게 한다.
      paw.rotation.x = lerp(lerp(-0.55 * fc.proud, -1.25, f.amount) - alt, -1.0, me.glide);
      paw.rotation.z = side * (2.1 * me.glide + 0.45 * f.amount * (1 - me.glide)) - side * 0.75 * fc.proud * (1 - f.amount);
      paw.position.z = SQ.shoulder[2] + alt * 0.05;
    }
    if (tail.current) {
      // 꼬리는 평소에도 살랑살랑 흔들리고(뿌리와 끝이 박자를 달리해 겹겹이), 몇 초에 한 번 탁 튕긴다(깨어 있을 때만).
      // 잘 때는 등에 덮고, 날 때는 뒤로 곧게 뻗는다. 숲을 지키는 이야기를 할 때는 꼬리털을 부풀린다.
      if (t > f.flickAt + 0.5) f.flickAt = t + 3.5 + Math.random() * 4;
      const flick = reducedMotion || t < f.flickAt ? 0 : Math.sin(((t - f.flickAt) / 0.5) * Math.PI) * 0.35 * me.awake;
      const sway = reducedMotion ? 0 : 1;
      tail.current.rotation.x = lerp(lerp(TAIL_SLEEP, TAIL_SIT, me.awake), TAIL_GLIDE, me.glide) + Math.sin(t * 2) * 0.05 * sway - flick + f.amount * 0.25;
      const wag = fc.expr !== "calm" && sinceExpr < 1.2 ? Math.sin(sinceExpr * 14) * 0.28 * (1 - sinceExpr / 1.2) * sway : 0;
      tail.current.rotation.z = lerp(TAIL_CURL, TAIL_LEAN + Math.sin(t * 1.3) * 0.12 * sway + wag, me.awake) * (1 - me.glide);
      const puff = 1 + 0.14 * f.amount;
      tail.current.scale.set(puff, 1, puff);
      if (tailTip.current) {
        tailTip.current.rotation.x = lerp(lerp(TAIL_TIP_SLEEP, -0.45, me.awake), 0.08, me.glide) + Math.sin(t * 2 - 0.9) * 0.09 * sway * me.awake - flick * 0.8;
        tailTip.current.rotation.z = lerp(TAIL_TIP_CURL, Math.sin(t * 1.3 - 0.9) * 0.22 * sway, me.awake) * (1 - me.glide);
      }
    }
    if (bubble.current) {
      // 말풍선은 자리 잡은 뒤에 뜨고(나는 동안에는 뜨지 않는다), 잠시 뒤 스르르 사라진다.
      const fade = bubbleShown ? Math.min(1, me.bubbleFor / 0.25, (BUBBLE_FOR - me.bubbleFor) / 0.5) : 0;
      bubble.current.visible = fade > 0.01;
      (bubble.current.material as THREE.SpriteMaterial).opacity = Math.max(0, fade);
      if (bubbleImage && fade > 0.01) {
        // 화면에서의 높이(CSS 픽셀) → 크기를 잃지 않는 스프라이트의 크기: 화면 높이에서 차지하는 몫 × 2·tan(시야각/2).
        // 날다람쥐 묶음의 크기(SIZE)가 곱해지므로 그만큼 나눈다.
        const cam = camera as THREE.PerspectiveCamera;
        const heightPx = bubbleImage.heightPx * (textPx / BUBBLE_FONT_PX);
        const h = (heightPx / Math.max(1, size.height)) * 2 * Math.tan(THREE.MathUtils.degToRad(cam.fov ?? 50) / 2) / SIZE;
        bubble.current.scale.set(h * bubbleImage.aspect, h, 1);
        // 화면 가장자리에서 잘리지 않게: 날다람쥐의 화면 위치에서 말풍선이 넘치는 만큼 꼬리의 자리를 옮긴다(가장자리 여백 8px).
        // 꼬리 자리가 바뀔 때만 그림을 다시 그린다(0.05 단위, 조금 흔들려도 다시 그리지 않게 0.06 넘게 달라질 때).
        bubble.current.getWorldPosition(bubbleAt).project(cam);
        const sx = ((bubbleAt.x + 1) / 2) * size.width;
        const w = heightPx * bubbleImage.aspect;
        const centeredLeft = sx - w / 2;
        let want = 0.5;
        if (centeredLeft < 8) want = (sx - 8) / w;
        else if (centeredLeft + w > size.width - 8) want = (sx - (size.width - 8 - w)) / w;
        want = Math.round(clamp(want, 0.15, 0.85) * 20) / 20;
        if (Math.abs(want - tailRef.current) > 0.06) {
          tailRef.current = want;
          setTailAt(want);
        }
      }
    }
  });

  if (!home) return null;

  return (
    <>
      {/* 벤치 곁에 떨어진 간식 부스러기. 보이기만 한다(줍거나 모으는 것이 아니다). */}
      {crumbGeo && (
        <mesh geometry={crumbGeo}>
          <meshLambertMaterial vertexColors flatShading />
        </mesh>
      )}
      <group
        ref={root}
        onClick={(event) => {
          // 날다람쥐를 직접 눌러도 부를 수 있다(부를 수 있는 거리에 있을 때만).
          event.stopPropagation();
          if (s.current.near) callSquirrel();
        }}
        scale={SIZE}
      >
        {/* 날다람쥐의 머리 위에 뜨는 작은 말풍선. 화면 가운데의 창이 아니라 날다람쥐에 붙어 있다. */}
        {bubbleImage && (
          <sprite ref={bubble} position={[0, BUBBLE_TIP, 0]} center={bubbleCenter} visible={false} renderOrder={5}>
            <spriteMaterial map={bubbleImage.map} transparent depthTest={false} opacity={0} sizeAttenuation={false} />
          </sprite>
        )}
        {/* 머리 위 표정 표시(신남·투덜·든든). 카메라를 향하는 2D 그림. */}
        {markTex && (
          <sprite ref={markRef} position={SQ.mark} visible={false} renderOrder={4}>
            <spriteMaterial map={markTex.excited} transparent depthWrite={false} opacity={0} />
          </sprite>
        )}
        {/* 모양과 재질은 모든 공간이 함께 쓰는 것이라 공간을 떠날 때 정리하지 않는다(dispose={null}). */}
        <group ref={body} dispose={null}>
          {/* 몸통·뒷발·목수건·밤 배지 */}
          <mesh geometry={geo.torso} material={mat.fur} castShadow />
          <group ref={head} position={SQ.head}>
            <mesh geometry={geo.head} material={mat.fur} castShadow />
            <group ref={cheeks}>
              <mesh geometry={geo.cheeks} material={mat.fur} />
            </group>
            <mesh geometry={geo.nose} material={mat.fur} />
            {([-1, 1] as const).map((side) => (
              <group key={side} ref={side < 0 ? earL : earR} position={[side * SQ.ear[0], SQ.ear[1], SQ.ear[2]]} rotation={[-0.12, 0, -side * 0.32]}>
                <mesh geometry={geo.ear} material={mat.fur} />
              </group>
            ))}
            {/* 눈: 뜬 눈(반짝임 포함), 감은 눈(잘 때·깜빡일 때), 웃는 눈. 하나만 보인다. */}
            <group position={[0, SQ.eyeY, 0]}>
              <group ref={eyes}>
                <mesh geometry={geo.eyes} material={mat.eye} />
              </group>
              <mesh ref={eyesShut} geometry={geo.eyesShut} material={mat.eye} visible={false} />
              <mesh ref={eyesHappy} geometry={geo.eyesHappy} material={mat.eye} visible={false} />
            </group>
            {([-1, 1] as const).map((side) => (
              <group key={side} ref={side < 0 ? browL : browR} position={[side * SQ.brow[0], SQ.brow[1], SQ.brow[2]]} rotation={[0, side * 0.42, 0]} scale={0.001} visible={false}>
                <mesh geometry={geo.brow} material={mat.fur} />
              </group>
            ))}
            {/* 입: 다문 ω(평소)와 얼굴에 붙인 벌린 입(말할 때·신남). 하나만 보인다. */}
            <mesh ref={mouthShut} geometry={geo.mouthClosed} material={mat.eye} position={SQ.mouth} />
            <group ref={mouth} position={SQ.mouth} scale={[1, 0.18, 1]} visible={false}>
              <mesh geometry={geo.mouthOpen} material={mat.eye} />
            </group>
          </group>
          {/* 앞발(밤주먹). 18차: 어깨를 축으로 돌 수 있게 묶었다(밤주먹을 들어 올릴 때, 날 때 팔을 벌릴 때). */}
          {([-1, 1] as const).map((side) => (
            <group key={side} ref={side < 0 ? pawL : pawR} position={[side * SQ.shoulder[0], SQ.shoulder[1], SQ.shoulder[2]]}>
              <mesh geometry={side < 0 ? geo.armL : geo.armR} material={mat.fur} />
            </group>
          ))}
          {/* 날개막: 날 때만 양옆으로 펴진다. */}
          <group ref={wings} scale={[0.001, 1, 1]} visible={false}>
            <mesh geometry={geo.membrane} material={mat.fur} />
          </group>
          {/* 꼬리: 넓고 납작한 털 뭉치 두 마디. */}
          <group ref={tail} position={SQ.tail}>
            <mesh geometry={geo.tailBase} material={mat.fur} castShadow />
            <group ref={tailTip} position={[0, SQ.tailBase, 0]}>
              <mesh geometry={geo.tailTip} material={mat.fur} castShadow />
            </group>
          </group>
        </group>
      </group>
    </>
  );
}
