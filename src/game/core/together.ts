/**
 * 함께 걷기: 같은 공간에 실제로 접속해 있는 여행자를 서로 보여 준다.
 *
 * - 누가 있는지(이름, 옷차림)는 Presence 로, 어디에 있는지는 Broadcast 로 주고받는다.
 * - 위치는 데이터베이스에 저장하지 않는다. 연결이 끊기면 그 여행자는 화면에서 사라진다.
 * - 접속 인원은 실제 연결 수만 센다. 연결되지 않았으면 아무 숫자도 보여 주지 않는다.
 * - 연결에 실패해도 혼자 걷는 데에는 영향이 없다.
 */

import type { RealtimeChannel } from "@supabase/supabase-js";
import { create } from "zustand";
import { ensureSession, getSupabase } from "@/lib/supabase";
import { HATS, heartColor, OUTFITS, type EyeStage, type HatId, type OutfitId } from "@/lib/traveler";
import { NICKNAME_STORED_MAX } from "@/lib/profile";
import { live } from "./store";
import type { SpaceId } from "./types";

/** 함께 걸을 수 있는 공간. 서버의 접속 권한도 이 네 곳만 허용한다. */
const ROOMS: SpaceId[] = ["dullegil", "library", "summit", "cablecar"];
/** 위치를 보내는 간격(ms). 움직이지 않을 때는 KEEPALIVE 마다 한 번만 보낸다. */
const SEND_EVERY = 110;
const KEEPALIVE = 2500;
/** 한 화면에 그리는 다른 여행자의 최대 수(휴대전화의 부담을 줄인다). */
export const MAX_VISIBLE_PEERS = 16;

export type TogetherStatus = "off" | "connecting" | "online" | "offline";
export type PeerPose = "stand" | "sit" | "lie" | "hidden" | "relax" | "lotus" | "hug";

export interface Me {
  nickname: string;
  outfit: OutfitId;
  hat: HatId | null;
  eyes: EyeStage;
  /** 티셔츠 하트의 색(#RRGGBB). */
  heart: string;
}

export interface Peer {
  id: string;
  nickname: string;
  /** 티셔츠 색(hex). */
  outfit: string;
  hat: HatId | null;
  eyes: EyeStage;
  heart: string;
  /** 티셔츠에 적힌 지역 이름. 옷에서 정해진다. */
  word: string;
  /** 17차: 이 여행자가 차지한 자리(벤치·침대·도서관 의자 등)의 이름과, 차지한 때(그 기기의 시각, ms). 없으면 null. */
  seat: string | null;
  seatAt: number;
  /** 17차: 도서관에서 몰입하기를 시작한 때(그 기기의 시각, ms)와 앉은 때. 머리 위의 착석·몰입 시간에 쓴다. */
  focusAt: number | null;
  breakAt: number | null;
}

/** 다른 여행자가 마지막으로 알려 준 자리. 매 프레임 읽으므로 React 바깥에 둔다. */
export interface PeerSpot {
  x: number;
  y: number;
  z: number;
  heading: number;
  pose: PeerPose;
  recline: number;
  prop: "book" | "camera" | "postcard" | "pencil" | null;
}

interface TogetherState {
  status: TogetherStatus;
  spaceId: SpaceId | null;
  peers: Peer[];
}

export const useTogether = create<TogetherState>(() => ({ status: "off", spaceId: null, peers: [] }));
export const peerSpots = new Map<string, PeerSpot>();

// 16차: 명상 자세 셋을 뒤에 더했다. 앞의 번호는 그대로라, 이전 화면은 모르는 번호를 서 있는 것으로 본다.
const POSES: PeerPose[] = ["stand", "sit", "lie", "hidden", "relax", "lotus", "hug"];
// 17차: 필기(pencil)를 뒤에 더했다. 앞의 번호는 그대로라, 이전 화면은 모르는 번호를 빈손으로 본다.
const PROPS = [null, "book", "camera", "postcard", "pencil"] as const;

let channel: RealtimeChannel | null = null;
let timer: number | null = null;
/** 방을 옮기는 사이에 늦게 도착한 응답을 버리기 위한 번호. */
let visit = 0;
let me: Me | null = null;
let myId: string | null = null;
let last = { x: NaN, z: NaN, heading: NaN, pose: "", prop: "", at: 0 };

function finite(v: unknown, min: number, max: number): number | null {
  return typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? v : null;
}

/** 다른 기기가 보낸 값은 그대로 믿지 않고 아는 값으로만 바꿔 쓴다. */
function toPeer(id: string, raw: unknown): Peer | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const nickname = typeof r.n === "string" ? Array.from(r.n.trim()).slice(0, NICKNAME_STORED_MAX).join("") : "";
  const outfit = OUTFITS.find((o) => o.id === r.o) ?? OUTFITS[0];
  const hat = HATS.find((h) => h.id === r.h)?.id ?? null;
  const eyes = r.e === 1 || r.e === 2 ? r.e : 0;
  const seat = typeof r.st === "string" && r.st.length <= 40 ? r.st : null;
  const time = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);
  return {
    id,
    nickname: nickname || "여행자",
    outfit: outfit.hex,
    hat,
    eyes,
    heart: heartColor(r.c),
    word: outfit.word,
    seat,
    seatAt: seat ? (time(r.sa) ?? 0) : 0,
    focusAt: time(r.fa),
    breakAt: time(r.ba),
  };
}

function readPresence(room: RealtimeChannel): void {
  const state = room.presenceState();
  const peers: Peer[] = [];
  for (const [id, metas] of Object.entries(state)) {
    if (id === myId) continue;
    const peer = toPeer(id, metas[metas.length - 1]);
    if (peer) peers.push(peer);
  }
  peers.sort((a, b) => a.id.localeCompare(b.id));
  for (const id of [...peerSpots.keys()]) if (!peers.some((p) => p.id === id)) peerSpots.delete(id);
  useTogether.setState({ peers });
  // 내가 차지한 자리를 다른 여행자가 먼저(또는 동시에, 번호가 앞서) 차지했다는 소식이 늦게 닿았으면 자리를 내준다.
  if (mySeat && seatRival(mySeat)) seatLost?.(mySeat);
}

function onSpot(payload: unknown): void {
  if (!Array.isArray(payload)) return;
  const [id, x, y, z, heading, pose, recline, prop] = payload as unknown[];
  // 지금 이 방에 있는 것으로 확인된 여행자의 자리만 받는다.
  if (typeof id !== "string" || id === myId || !useTogether.getState().peers.some((p) => p.id === id)) return;
  const px = finite(x, -5000, 5000);
  const py = finite(y, -500, 2000);
  const pz = finite(z, -5000, 5000);
  const ph = finite(heading, -1000, 1000);
  if (px === null || py === null || pz === null || ph === null) return;
  peerSpots.set(id, {
    x: px,
    y: py,
    z: pz,
    heading: ph,
    pose: POSES[finite(pose, 0, POSES.length - 1) ?? 0] ?? "stand",
    recline: finite(recline, 0, 1.6) ?? 0,
    prop: PROPS[finite(prop, 0, PROPS.length - 1) ?? 0] ?? null,
  });
}

function sendSpot(): void {
  if (!channel || !myId || useTogether.getState().status !== "online" || document.hidden) return;
  const now = performance.now();
  const prop = live.prop ?? "";
  const moved =
    Math.abs(live.playerX - last.x) > 0.02 ||
    Math.abs(live.playerZ - last.z) > 0.02 ||
    Math.abs(live.heading - last.heading) > 0.03 ||
    live.pose !== last.pose ||
    prop !== last.prop;
  if (!moved && now - last.at < KEEPALIVE) return;
  last = { x: live.playerX, z: live.playerZ, heading: live.heading, pose: live.pose, prop, at: now };
  const round = (v: number) => Math.round(v * 100) / 100;
  void channel.send({
    type: "broadcast",
    event: "spot",
    payload: {
      s: [myId, round(live.playerX), round(live.playerY), round(live.playerZ), round(live.heading), POSES.indexOf(live.pose), round(live.recline), PROPS.indexOf(live.prop)],
    },
  });
}

function trackMe(room: RealtimeChannel): void {
  if (!me) return;
  void room.track({ n: me.nickname, o: me.outfit, h: me.hat, e: me.eyes, c: me.heart, st: mySeat ?? undefined, sa: mySeat ? mySeatAt : undefined, fa: myFocusAt ?? undefined, ba: myBreakAt ?? undefined });
}

/**
 * 17차(지시 7-1, 10-2·10-6): 자리 차지하기. 별도의 서버 잠금 없이, 함께 걷기의 Presence(접속해 있는 동안만 서버가 들고 있는 값)에
 * "내가 차지한 자리"를 함께 싣는다. 접속이 끊기면 서버가 그 값을 저절로 지우므로 자리가 풀린다. 데이터베이스에는 저장하지 않는다.
 *
 * 거의 동시에 같은 자리를 고르면: 먼저 고른 사람이 차지한다. 두 기기의 시각 차이를 생각해 1.5초 안이면 동시로 보고,
 * 익명 번호가 앞서는 사람이 차지한다. 두 기기가 같은 값을 보고 같은 답을 내므로 한 사람만 남는다.
 * 기기 시각이 1.5초 넘게 틀린 기기끼리는 드물게 판단이 어긋날 수 있다(docs/DECISIONS.md B200).
 */
let mySeat: string | null = null;
let mySeatAt = 0;
let myFocusAt: number | null = null;
let myBreakAt: number | null = null;
const SAME_MOMENT = 1500;
let seatLost: ((seat: string) => void) | null = null;

/** 내가 차지한 자리를 알린다(null 이면 비움). 같은 자리를 다시 알리면 처음 차지한 때를 그대로 둔다. */
export function claimSeat(seat: string | null): void {
  if (seat === mySeat) return;
  mySeat = seat;
  mySeatAt = seat ? Date.now() : 0;
  if (!seat) {
    myFocusAt = null;
    myBreakAt = null;
  }
  if (channel && useTogether.getState().status === "online") trackMe(channel);
}

/** 17차: 도서관의 몰입 상태를 알린다(몰입을 시작한 때, 잠시 쉬기 시작한 때). 함께 있는 여행자의 머리 위에 보인다. */
export function shareFocus(focusAt: number | null, breakAt: number | null): void {
  if (focusAt === myFocusAt && breakAt === myBreakAt) return;
  myFocusAt = focusAt;
  myBreakAt = breakAt;
  if (channel && useTogether.getState().status === "online") trackMe(channel);
}

/** 이 자리를 나보다 먼저(또는 동시에, 번호가 앞서) 차지한 다른 여행자. 없으면 null. */
export function seatRival(seat: string, mine = mySeat === seat ? mySeatAt : Date.now()): Peer | null {
  for (const p of useTogether.getState().peers) {
    if (p.seat !== seat) continue;
    if (p.seatAt < mine - SAME_MOMENT) return p;
    if (Math.abs(p.seatAt - mine) <= SAME_MOMENT && myId && p.id < myId) return p;
  }
  return null;
}

/**
 * 18차: 이 자리를 이미 차지했다고 알려 온 다른 여행자(시각은 따지지 않는다). 없으면 null.
 * 이미 알고 있는 남의 자리는 고르지 않는다. 고르면 1.5초 "동시" 규칙 때문에, 먼저 와서 누워 있던 사람이
 * 번호 순서로 밀려날 수 있었다(docs/AI_WORKLOG.md 169). 동시 규칙(seatRival)은 서로의 소식을 아직 모를 때만 쓴다.
 */
export function seatHolder(seat: string): Peer | null {
  return useTogether.getState().peers.find((p) => p.seat === seat) ?? null;
}

/** 같은 방에 다른 여행자가 실제로 있는지(자리 확인을 기다릴 필요가 있는지). */
export function hasPeers(): boolean {
  return useTogether.getState().status === "online" && useTogether.getState().peers.length > 0;
}

/** 차지한 자리를 나중에(늦게 도착한 소식으로) 잃었을 때 부를 함수. store 가 등록한다. */
export function onSeatLost(handler: (seat: string) => void): void {
  seatLost = handler;
}

/** 공간에 들어설 때 부른다. 이미 다른 방에 있으면 그 연결을 먼저 정리한다. */
export async function joinRoom(spaceId: SpaceId, look: Me): Promise<void> {
  leaveRoom();
  me = look;
  const supabase = getSupabase();
  if (!supabase || !ROOMS.includes(spaceId)) return;
  const mine = ++visit;
  useTogether.setState({ status: "connecting", spaceId, peers: [] });

  const session = await ensureSession();
  if (mine !== visit) return;
  if (!session) {
    useTogether.setState({ status: "offline" });
    return;
  }
  myId = session.userId;
  // 자동 점검이 다른 여행자의 자리를 읽을 수 있게 내어 둔다(화면에는 영향이 없다).
  if (navigator.webdriver) {
    (window as unknown as { __peerSpots?: typeof peerSpots }).__peerSpots = peerSpots;
    // 17차: 다른 여행자가 차지한 자리와 몰입 상태(Presence로 받은 값)를 점검이 읽는다.
    (window as unknown as { __together?: typeof useTogether }).__together = useTogether;
  }
  // 비공개 방은 접속할 때 서버가 권한을 확인한다. 그 전에 실시간 연결에 익명 번호를 알려 둔다.
  await supabase.realtime.setAuth();
  if (mine !== visit) return;

  const room = supabase.channel(`sanneomeosan:${spaceId}`, {
    config: { private: true, broadcast: { self: false }, presence: { key: session.userId } },
  });
  channel = room;
  room
    .on("presence", { event: "sync" }, () => {
      if (channel === room) readPresence(room);
    })
    .on("broadcast", { event: "spot" }, (message) => {
      if (channel === room) onSpot((message.payload as { s?: unknown } | undefined)?.s);
    })
    .subscribe((status) => {
      if (channel !== room) return;
      if (status === "SUBSCRIBED") {
        useTogether.setState({ status: "online" });
        last.at = 0;
        // 다시 연결되었을 때에도 내 모습을 새로 알린다.
        trackMe(room);
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        // 연결이 끊긴 동안에는 남아 있는 사람이 있는 것처럼 보이지 않게 비운다. 다시 붙는 일은 라이브러리가 맡는다.
        peerSpots.clear();
        useTogether.setState({ status: "offline", peers: [] });
      }
    });
  timer = window.setInterval(sendSpot, SEND_EVERY);
}

/** 내 이름이나 옷차림이 바뀌면 같은 방의 여행자들에게 다시 알린다. */
export function updateMe(look: Me): void {
  me = look;
  if (channel && useTogether.getState().status === "online") trackMe(channel);
}

/** 공간을 떠나거나 함께 걷기를 끌 때 부른다. */
export function leaveRoom(): void {
  visit++;
  if (timer !== null) window.clearInterval(timer);
  timer = null;
  const room = channel;
  channel = null;
  if (room) void getSupabase()?.removeChannel(room);
  peerSpots.clear();
  last = { x: NaN, z: NaN, heading: NaN, pose: "", prop: "", at: 0 };
  useTogether.setState({ status: "off", spaceId: null, peers: [] });
}
