import { create } from "zustand";
import { BRAND } from "@/lib/brand";
import type { SpaceId } from "./types";

/**
 * 남산골 밤주먹(18차 정정의 공식 이름. 17차의 "후암동불주먹"은 이제 운영자의 닉네임 "후암동 불주먹"이라 쓰지 않는다).
 * 종족은 날다람쥐, 별명은 남산의 수호자, 남산을 누구보다 잘 아는 고인물이다. 다정하고 장난스럽지만, 무단투기·흡연처럼
 * 남산을 해치는 일에는 정의감을 보인다(대표 대사 SQUIRREL_LINES.fist). 이름은 src/lib/brand.ts 의 BRAND.squirrel 하나만 쓴다.
 * 공간마다 한 마리만, 정해진 자리에 있다(도서관의 창가 책상, 둘레길의 나의 돌탑 곁, 전망대의 정자 쪽 광장 모퉁이).
 * 코드 안의 이름(squirrel)과 저장 열쇠는 예전 그대로 둔다(지시 8-6: 내부 식별자 보존).
 *
 * - 이 기기 안에서만 산다. 다른 여행자의 화면에는 보이지 않고, 함께 걷기의 서버로 아무것도 보내지 않는다.
 * - 17차: 처음 온 여행자에게만 한 번 다가와 튜토리얼을 들려준다. 마친 것은 이 기기에 저장하고(TUTORIAL_KEY),
 *   그 뒤로는 어느 공간에서도, 다시 들어와도 먼저 다가오거나 대화창을 열지 않는다. 여행자가 곁에 가서 말을 걸 때만 이야기한다.
 * - 케이블카처럼 자리를 정해 주지 않은 공간에는 나타나지 않는다.
 * - 대사는 기획자가 정한 상황별 대사(지시 8-5)의 상황과 열쇠를 그대로 쓴다. 튜토리얼과 공간 안내는 예전 안내를 이 친구의 말투로 옮긴 것이다(B197).
 *   18h(지시 11): 성격 "하찮고 정의로운 남산골 밤주먹"(남산의 수호자, 고인물, 친근한 이웃, 조금 허술하고 은근히 강한 척,
 *   잘못된 행동에는 작지만 단호하게)에 맞게 문장을 가볍게 고쳤다. 상황·등장 조건·이어지는 일은 그대로다.
 */

export const SQUIRREL_NAME = BRAND.squirrel;
export const SQUIRREL_TITLE = "남산의 수호자";
/** 종족 이름. 화면 읽기 안내에서 무엇인지 알려 줄 때 쓴다. */
export const SQUIRREL_KIND = "날다람쥐";

/**
 * 상황별 대사(17차 지시 8-5의 상황과 열쇠 그대로). 18h(지시 11): "하찮고 정의로운 남산골 밤주먹"에 맞게 문장만 가볍게 고쳤다.
 * 다정함은 두고, 은근히 강한 척하다 허술함이 드러나는 말투를 섞고, 무단투기·흡연에는 작지만 단호하게(무섭거나 거칠지 않게).
 * 어느 상황에 어떤 말이 나오는지(열쇠, 등장 조건, 이어지는 일)는 바꾸지 않았다. 운영자 닉네임은 여기에 쓰지 않는다.
 */
export const SQUIRREL_LINES = {
  first: "어이, 신참 여행자! 남산은 내가 좀 알지. 길은… 거의 다 외웠어!",
  again: "오, 또 왔구먼! 흠흠, 기다린 건 아니고 마침 순찰 중이었어.",
  forest: "오호, 눈썰미 좋은데? 나도 방금 보려던 참이었어!",
  cairn: "좋아, 그 소원 내가 지켜 줄게. 돌이 안 굴러가게!",
  litter: "잠깐! 쓰레기는 주머니에 쏙. 남산 수호자로서 이건 못 넘어가!",
  smoking: "숲에서 담배는 안 돼! 나무도, 새도, 나도 콜록거린다고.",
  feedback: "뭐든 말해 봐! 운영자한테 한 글자도 안 빼고 전해 줄게.",
  bye: "또 와! 남산은 내가 지키고 있을게. 낮잠 시간만 빼고!",
  /** 대표 대사(지시 8-1). 18h: 첫마디는 그대로 두고, 겁주는 말("가만두지 않을 거야") 대신 작은 주먹과 큰 정의감의 엇갈림으로. */
  fist: "내 밤주먹 맛 좀 볼래? …주먹은 작아도 남산 지키는 마음은 크다고!",
} as const;

/** 튜토리얼을 마쳤는지 이 기기에 적어 두는 곳. 서버로 보내지 않는다. */
const TUTORIAL_KEY = "sanneomeosan:v1:squirrel";

let tutorialDone: boolean | null = null;

/** 이 기기에서 튜토리얼을 마쳤는지. */
export function isTutorialDone(): boolean {
  if (tutorialDone === null) {
    try {
      tutorialDone = JSON.parse(window.localStorage.getItem(TUTORIAL_KEY) ?? "{}").tutorial === true;
    } catch {
      tutorialDone = false;
    }
  }
  return tutorialDone;
}

/** 튜토리얼을 마쳤다고 적는다. 대화창을 닫는 순간(마지막까지 보지 않고 닫아도) 마친 것으로 본다. */
export function markTutorialDone(): void {
  tutorialDone = true;
  try {
    window.localStorage.setItem(TUTORIAL_KEY, JSON.stringify({ tutorial: true, at: new Date().toISOString() }));
  } catch {
    // 저장소를 쓸 수 없는 브라우저: 이번 방문 동안만 기억한다.
  }
}

/** 대화창 안에서 보이는 것: 고르는 메뉴, 이야기, 의견 쓰기. */
export type TalkView = "menu" | "talk" | "feedback";

interface SquirrelState {
  /** 지금 이 공간에 나와 있는 날다람쥐의 수. 언제나 0 또는 1이다. */
  count: number;
  spaceId: SpaceId | null;
  /** 대화 창이 열려 있는지. */
  open: boolean;
  view: TalkView;
  /** 지금 이야기가 튜토리얼인지(닫으면 마친 것으로 적는다). */
  tutorial: boolean;
  lines: string[];
  index: number;
  /** 여행자가 말을 걸 수 있는 거리에 있는지. */
  near: boolean;
  /** 여행자가 말을 걸었다. 곁에 있으면 그 자리에서 이야기한다. */
  called: boolean;
  /**
   * 돌탑을 쓰는 동안(돌탑 창이 떠 있는 동안) 곁에서 지켜본다(16차). 17차부터는 돌탑 곁이 제자리라 날아오지 않고
   * 그 자리에서 돌탑을 바라본다. lookX, lookZ 는 바라볼 곳(돌탑). null 이면 쉬던 모습으로 돌아간다.
   */
  attend: { x: number; z: number; lookX: number; lookZ: number } | null;
  /**
   * 곁에서 건네는 짧은 한마디(돌탑에 돌을 올릴 때, 작별할 때). 대화 창을 띄우지 않고 머리 위의 작은 말풍선으로만 보인다.
   * key 가 바뀔 때마다 새로 반응한다. 말풍선이 사라질 즈음이나 돌탑을 떠날 때 비워, 다음 화면에 남지 않게 한다.
   */
  cheer: { key: number; text: string } | null;
  /** 말풍선 그림에 쓰는 마지막 한마디. cheer 를 비운 뒤에도 말풍선이 부드럽게 사라지도록 남겨 둔다. */
  bubbleText: string;
}

export const useSquirrel = create<SquirrelState>(() => ({
  count: 0,
  spaceId: null,
  open: false,
  view: "menu",
  tutorial: false,
  lines: [],
  index: 0,
  near: false,
  called: false,
  attend: null,
  cheer: null,
  bubbleText: "",
}));

let cheerKey = 0;
let cheerTimer: ReturnType<typeof setTimeout> | null = null;
/** 말풍선이 떠 있는 시간(초). 날다람쥐의 그림과 화면 읽기 안내가 같은 값을 쓴다. */
export const BUBBLE_SECONDS = 3.6;

/** 곁에서 한마디 건넨다. 평가하거나 점수를 주는 것이 아니라, 옆에서 지켜보고 응원하는 것이다. */
export function cheerSquirrel(text: string): void {
  cheerKey += 1;
  const key = cheerKey;
  useSquirrel.setState({ cheer: { key, text }, bubbleText: text });
  if (cheerTimer) clearTimeout(cheerTimer);
  cheerTimer = setTimeout(() => {
    if (useSquirrel.getState().cheer?.key === key) useSquirrel.setState({ cheer: null });
  }, (BUBBLE_SECONDS + 0.4) * 1000);
}

let lastPick = -1;
/**
 * 17차(지시 9): 돌을 올릴 때마다 대사 풀에서 하나를 고른다. 바로 앞의 대사는 다시 고르지 않는다.
 * 무작위라 같은 순서를 반복하지 않지만, 두 번 연달아 같은 말은 하지 않는다.
 */
export function pickLine(pool: readonly string[], random: () => number = Math.random): string {
  if (pool.length === 0) return "";
  if (pool.length === 1) return pool[0];
  let i = Math.floor(random() * (pool.length - 1));
  if (i >= lastPick && lastPick >= 0) i += 1;
  i = Math.min(pool.length - 1, i);
  lastPick = i;
  return pool[i];
}

/** 곁에서 지켜봐 달라고 하거나(spot), 이제 쉬어도 된다고 한다(null). 그만둘 때는 남은 한마디도 지운다. */
export function attendSquirrel(spot: { x: number; z: number; lookX: number; lookZ: number } | null): void {
  if (spot) useSquirrel.setState({ attend: spot });
  else useSquirrel.setState({ attend: null, cheer: null });
}

/** 말을 건다. 실제로 대화를 여는 일은 날다람쥐(Squirrel)가 한다. */
export function callSquirrel(): void {
  useSquirrel.setState({ called: true, near: false });
}

let toldDonkatsu = false;
/** 이번 방문에서 이미 튜토리얼로 다가간 적이 있는지(다른 공간으로 옮겨도 다시 다가가지 않는다). */
let approachedOnce = false;

/**
 * 먼저 다가가 말을 걸 일이 이미 끝났는지. 17차: 공간마다가 아니라, 이 기기에서 튜토리얼을 한 번 마쳤으면 어디서든 끝이다.
 */
export function hasGreeted(): boolean {
  return isTutorialDone() || approachedOnce || stayHome();
}

let homeOnly: boolean | null = null;
/**
 * 점검용: 주소에 ?squirrel=home 을 붙이면 날다람쥐가 먼저 다가오지 않고 제자리에만 있는다.
 * 다른 것을 찍거나 점검할 때 대화 창이 끼어들지 않게 하기 위함이다. 말을 걸면 여전히 이야기한다.
 */
function stayHome(): boolean {
  if (homeOnly === null) {
    try {
      homeOnly = new URLSearchParams(window.location.search).get("squirrel") === "home";
    } catch {
      homeOnly = false;
    }
  }
  return homeOnly;
}

/**
 * 공간 안내(말 걸기). 16차까지의 안내 내용을 날다람쥐(남산골 밤주먹)의 말투로 옮겼다(B197).
 * 튜토리얼은 처음 만난 공간의 안내 앞에 첫 인사를, 뒤에 기본 이용 방법을 붙인다.
 */
const GUIDE: Partial<Record<SpaceId, string[]>> = {
  // 18h(지시 11): 안내의 내용(무엇이 어디에 있고 무엇을 할 수 있는지)은 그대로 두고, 밤주먹의 말투를 조금 더했다.
  dullegil: [
    "길을 따라 조금 걸으면 숲의 침대가 있어. 누워서 하늘 보기 딱 좋지. 내 단골 낮잠 자리야.",
    "나는 주로 나의 돌탑 곁에서 보초를 서. 소원을 적고 돌을 올리면 옆에서 지켜봐 줄게.",
  ],
  library: [
    "…아, 조는 거 아니야. 눈 감고 순찰하던 중이었어.",
    "빈 의자에 앉으면 책을 읽거나, 몰입하기를 눌러 각자 할 일에 몰입할 수 있어. 여기선 나도 조용히 할게.",
    "마음에 남은 문장은 책갈피로 남겨 둬. 날짜와 함께 간직돼.",
  ],
  summit: [
    "서울의 밤을 보러 왔구먼. 불빛을 세어 보려다 매번 까먹는 곳이지.",
    "난간에 서면 야경을 볼 수 있고, 하트 앞에서는 자물쇠를 걸 수 있어.",
    "남산 너머의 서울이 궁금해지면 ‘장소 이동’에서 찾아봐.",
  ],
};

/**
 * 튜토리얼의 기본 이용 방법(처음 한 번). 예전 둘레길 안내의 "화면 아래 버튼" 문장을 옮겼다.
 * 18h: 아래 메뉴 가운데 명상하기·숲의 발견은 자리를 옮기지 않고 그 자리에서 열리므로, "그 자리로 바로 데려다줄 거야"를 사실대로 고쳤다.
 */
const BASICS = [
  "어디로 갈지 모르겠으면 화면 아래의 버튼을 눌러 봐. 여기서 할 수 있는 일이 다 모여 있어.",
  "다른 곳이 궁금하면 오른쪽 위의 ‘장소 이동’을 눌러. 나한테 할 말이 생기면 언제든 곁에 와서 말을 걸어. 수호자도 이웃 얘기는 늘 들어 주거든.",
];

/** 숲을 지키는 이야기(말 걸기 안의 한 갈래). 기획자가 정한 대사만 쓴다. 여행자의 행동을 살피고 하는 말이 아니다. */
const GUARDIAN = [SQUIRREL_LINES.litter, SQUIRREL_LINES.smoking, SQUIRREL_LINES.fist];

export interface SquirrelContext {
  /** 남산의 네 공간을 모두 다녀왔는지. */
  visitedAll: boolean;
  /** 지금 왕돈까스를 쓰고 있는지. */
  wearingDonkatsu: boolean;
}

let lastSpace: SpaceId | null = null;
let lastContext: SquirrelContext = { visitedAll: false, wearingDonkatsu: false };

/**
 * 대화를 연다. 17차: 처음 온 여행자(튜토리얼을 마치지 않음)에게는 첫 인사와 이 공간의 안내, 기본 이용 방법을 들려준다.
 * 튜토리얼을 마친 여행자가 말을 걸면 재방문 인사와 함께 메뉴(말 걸기, 의견 전달하기)를 보여 준다.
 */
export function openSquirrelTalk(spaceId: SpaceId, context: SquirrelContext): void {
  const guide = GUIDE[spaceId] ?? [];
  if (guide.length === 0) return;
  lastSpace = spaceId;
  lastContext = context;
  approachedOnce = true;
  if (!isTutorialDone()) {
    useSquirrel.setState({ open: true, view: "talk", tutorial: true, lines: [SQUIRREL_LINES.first, ...guide, ...BASICS], index: 0, near: false, called: false });
    return;
  }
  useSquirrel.setState({ open: true, view: "menu", tutorial: false, lines: [SQUIRREL_LINES.again], index: 0, near: false, called: false });
}

/** 메뉴의 "말 걸기": 이 공간의 안내와, 네 곳을 다 다녀왔으면 새 장식 소식을 한 번. */
export function talkGuide(): void {
  const lines = [...(lastSpace ? (GUIDE[lastSpace] ?? []) : [])];
  if (lastContext.visitedAll && !lastContext.wearingDonkatsu && !toldDonkatsu) {
    toldDonkatsu = true;
    lines.unshift("남산의 네 곳을 모두 다녀왔구먼! ‘나의 여행자’에서 남산 왕돈까스를 머리에 올려 볼 수 있어. 먹는 건 아니고!");
  }
  useSquirrel.setState({ view: "talk", lines, index: 0 });
}

/** 말 걸기 안의 "숲을 지키는 이야기". */
export function talkGuardian(): void {
  useSquirrel.setState({ view: "talk", lines: [...GUARDIAN], index: 0 });
}

/** 메뉴로 돌아간다. */
export function talkMenu(): void {
  useSquirrel.setState({ view: "menu", lines: [SQUIRREL_LINES.again], index: 0 });
}

/** 메뉴의 "의견 전달하기". */
export function talkFeedback(): void {
  useSquirrel.setState({ view: "feedback" });
}

/** 대화를 닫는다. 튜토리얼이었으면 마친 것으로 적는다. 작별 인사는 머리 위의 작은 말풍선으로 남긴다. */
export function closeSquirrelTalk(): void {
  const state = useSquirrel.getState();
  if (!state.open) return;
  if (state.tutorial) markTutorialDone();
  useSquirrel.setState({ open: false, tutorial: false, view: "menu" });
  cheerSquirrel(SQUIRREL_LINES.bye);
}
