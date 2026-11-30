import { create } from "zustand";
import type { SpaceId } from "./types";

/**
 * 날다람쥐, 남산의 터줏대감.
 * 남산에 오래 살아온 안내자다. 공간마다 한 마리만, 정해진 자리에 있다(도서관의 창가 책상, 둘레길의 해맞이 벤치 옆, 전망대의 정자).
 *
 * - 이 기기 안에서만 산다. 다른 여행자의 화면에는 보이지 않고, 함께 걷기의 서버로 아무것도 보내지 않는다.
 * - 처음 가까이 왔을 때 한 번만 다가와 말을 건다. 그 뒤로는 여행자가 먼저 말을 걸 때만 이야기한다(대화를 강요하지 않는다).
 * - 케이블카처럼 자리를 정해 주지 않은 공간에는 나타나지 않는다.
 */

export const SQUIRREL_NAME = "날다람쥐";
export const SQUIRREL_TITLE = "남산의 터줏대감";

interface SquirrelState {
  /** 지금 이 공간에 나와 있는 날다람쥐의 수. 언제나 0 또는 1이다. */
  count: number;
  spaceId: SpaceId | null;
  /** 대화 창이 열려 있는지. */
  open: boolean;
  lines: string[];
  index: number;
  /** 여행자가 날다람쥐를 부를 수 있는 거리에 있는지. */
  near: boolean;
  /** 여행자가 날다람쥐를 불렀다. 멀리 있으면 날아와서, 곁에 있으면 그 자리에서 이야기한다. */
  called: boolean;
  /**
   * 곁에 머무는 자리(16차). 여행자가 돌탑을 쓰는 동안(돌탑 창이 떠 있는 동안) 날다람쥐가 와서 지켜보는 곳이다.
   * x, z 는 설 자리, lookX, lookZ 는 바라볼 곳(돌탑). null 이 되면 제자리로 돌아간다.
   */
  attend: { x: number; z: number; lookX: number; lookZ: number } | null;
  /**
   * 곁에서 건네는 짧은 한마디(돌탑에 돌을 올릴 때). 대화 창을 띄우지 않고 날다람쥐 머리 위의 작은 말풍선으로만 보인다.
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

/** 날다람쥐가 곁에서 한마디 건넨다. 평가하거나 점수를 주는 것이 아니라, 옆에서 지켜보고 응원하는 것이다. */
export function cheerSquirrel(text: string): void {
  cheerKey += 1;
  const key = cheerKey;
  useSquirrel.setState({ cheer: { key, text }, bubbleText: text });
  if (cheerTimer) clearTimeout(cheerTimer);
  cheerTimer = setTimeout(() => {
    if (useSquirrel.getState().cheer?.key === key) useSquirrel.setState({ cheer: null });
  }, (BUBBLE_SECONDS + 0.4) * 1000);
}

/** 날다람쥐에게 곁에 와 있어 달라고 하거나(spot), 이제 돌아가도 된다고 한다(null). 돌아갈 때는 남은 한마디도 지운다. */
export function attendSquirrel(spot: { x: number; z: number; lookX: number; lookZ: number } | null): void {
  if (spot) useSquirrel.setState({ attend: spot });
  else useSquirrel.setState({ attend: null, cheer: null });
}

/** 날다람쥐를 부른다. 실제로 말을 여는 일은 날다람쥐(Squirrel)가 한다. */
export function callSquirrel(): void {
  useSquirrel.setState({ called: true, near: false });
}

/** 이번 방문에서 이미 먼저 말을 건 공간. 한 공간에서 두 번 다가가지 않는다. */
const greeted = new Set<string>();
let toldDonkatsu = false;

export function hasGreeted(spaceId: SpaceId): boolean {
  return greeted.has(spaceId) || stayHome();
}

let homeOnly: boolean | null = null;
/**
 * 점검용: 주소에 ?squirrel=home 을 붙이면 날다람쥐가 먼저 다가오지 않고 제자리에만 있는다.
 * 다른 것을 찍거나 점검할 때 대화 창이 끼어들지 않게 하기 위함이다. 부르면 여전히 온다.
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

const GUIDE: Partial<Record<SpaceId, string[]>> = {
  dullegil: [
    "어서 와요. 나는 남산에 오래 산 날다람쥐예요.",
    "길을 따라 조금 걸으면 숲의 침대가 있어요. 누워서 하늘을 올려다보기 좋아요.",
    "어디로 갈지 모르겠으면 화면 아래의 버튼을 눌러 보세요. 그 자리로 바로 데려다줘요.",
  ],
  library: [
    "…아, 햇볕이 좋아서 깜빡 졸았어요.",
    "창가 자리에 앉으면 책을 읽거나, 시간을 정해 집중할 수 있어요.",
    "마음에 남은 문장은 책갈피로 남겨 두세요. 날짜와 함께 간직돼요.",
  ],
  summit: [
    "서울의 밤을 보러 왔군요.",
    "난간에 서면 야경을 볼 수 있고, 하트 앞에서는 자물쇠를 걸 수 있어요.",
    "남산 너머의 서울이 궁금해지면 ‘장소 이동’에서 찾아보세요.",
  ],
};

export interface SquirrelContext {
  /** 남산의 네 공간을 모두 다녀왔는지. */
  visitedAll: boolean;
  /** 지금 왕돈까스를 쓰고 있는지. */
  wearingDonkatsu: boolean;
}

/**
 * 대화를 연다. 처음 만났을 때는 인사부터, 다시 말을 걸었을 때는 안내만 들려준다.
 * 네 공간을 모두 다녀온 뒤에는 새로 쓸 수 있게 된 장식을 한 번 알려 준다.
 */
export function openSquirrelTalk(spaceId: SpaceId, context: SquirrelContext): void {
  const guide = GUIDE[spaceId] ?? [];
  if (guide.length === 0) return;
  const first = !greeted.has(spaceId);
  greeted.add(spaceId);
  const lines = first ? [...guide] : guide.slice(1);
  if (context.visitedAll && !context.wearingDonkatsu && !toldDonkatsu) {
    toldDonkatsu = true;
    lines.splice(first ? 1 : 0, 0, "남산의 네 곳을 모두 다녀왔네요. ‘나의 여행자’에서 남산 왕돈까스를 머리에 올려 볼 수 있어요.");
  }
  useSquirrel.setState({ open: true, lines, index: 0, near: false, called: false });
}

export function closeSquirrelTalk(): void {
  if (useSquirrel.getState().open) useSquirrel.setState({ open: false });
}
