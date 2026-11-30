import * as THREE from "three";

/**
 * 남산골 밤주먹의 머리 위에 뜨는 작은 말풍선 그림(화면 가운데의 창이 아니다).
 * 18차 디자인 보완: 대화 창(.squirrel-talk)과 같은 아이보리 바탕·짙은 초록 글자·본문 글꼴을 쓰고,
 * 은은한 그림자와 얇은 초록 테두리, 부드럽게 휘어 날다람쥐를 가리키는 꼬리로 다듬었다.
 * 글자의 크기는 한 줄이든 두 줄이든 같다(두 줄이면 말풍선이 그만큼 커진다). 예전에는 두 줄이면 글자가 작아졌다.
 * 18h: 말풍선은 거리와 상관없이 화면에서 늘 같은 크기로 보인다(글자 PC 16px·휴대전화 14px, Squirrel.tsx). 여백·꼬리·그림자도 줄였다.
 * 그림은 화면에 보일 크기 그대로(기기의 화소 배율까지) 그려, 줄여 보일 때 글자가 흐려지지 않게 한다.
 */

/**
 * 18h(지시 10: 말풍선 크기): 말풍선의 치수를 재는 기준 글자 크기(픽셀). 아래의 여백·줄 높이·꼬리는 이 글자 크기에 맞춘 값이다.
 * 화면에서는 글자가 PC 에서 BUBBLE_TEXT_PX.pc, 휴대전화에서 .touch 픽셀로 보이도록 말풍선 전체를 그 비율로 줄인다(Squirrel.tsx).
 * 예전에는 말풍선을 세계 크기로 정해, 카메라가 가까운 돌탑 앞에서 글자가 24px 가까이, 두 줄이면 폭이 230px 넘게 되어
 * 작은 날다람쥐와 풍경보다 말풍선이 먼저 보였다.
 */
export const BUBBLE_FONT_PX = 52;
/**
 * 화면에서 보이는 글자의 크기(CSS 픽셀). PC 는 대화창 본문(약 15px)과 비슷하게, 휴대전화는 좁은 화면에서 풍경을 덜 가리도록 조금 작게.
 * (예전 휴대전화의 말풍선은 카메라가 멀어 글자가 약 14px 로 보였다. 그 크기는 그대로 두고 여백만 줄였다.)
 */
export const BUBBLE_TEXT_PX = { pc: 16, touch: 14 } as const;
/** 그림 아래의 그림자 여백(픽셀). 꼬리 끝이 이만큼 위에 있다. */
export const BUBBLE_BOTTOM_PX = 10;

/** 열네 글자가 넘는 한마디는 가운데에 가장 가까운 띄어쓰기에서 두 줄로 나눈다(16차). */
export function splitLine(text: string): string[] {
  if (text.length <= 14) return [text];
  const mid = text.length / 2;
  let best = -1;
  for (let i = 0; i < text.length; i += 1) if (text[i] === " " && (best < 0 || Math.abs(i - mid) < Math.abs(best - mid))) best = i;
  return best < 0 ? [text] : [text.slice(0, best), text.slice(best + 1)];
}

export interface BubbleImage {
  map: THREE.CanvasTexture;
  /** 가로 ÷ 세로. */
  aspect: number;
  /** 그림의 높이(기준 글자 BUBBLE_FONT_PX 로 잰 픽셀). 화면에서의 높이는 이 값 × (화면 글자 크기 ÷ BUBBLE_FONT_PX). */
  heightPx: number;
  /** 줄 수(1 또는 2). */
  lines: number;
  /** 꼬리 끝의 가로 자리(그림 폭에 대한 비율, 0.5 = 가운데). 화면 가장자리에서는 말풍선만 안쪽으로 밀고 꼬리는 날다람쥐를 가리킨다. */
  tailAt: number;
}

/**
 * pixelScale: 실제로 그릴 배율(화면 글자 크기 × 화소 배율 ÷ BUBBLE_FONT_PX). 1이면 기준 크기로 그린다.
 * tailAt: 꼬리를 둘 가로 자리(폭에 대한 비율). 둥근 모서리를 넘지 않게 안쪽으로 맞춘다.
 */
export function drawBubble(text: string, pixelScale = 1, tailAt = 0.5): BubbleImage | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  const probe = canvas.getContext("2d");
  if (!probe) return null;
  const family = getComputedStyle(document.documentElement).getPropertyValue("--font-sans-kr").trim() || "sans-serif";
  const font = `500 ${BUBBLE_FONT_PX}px ${family}`;
  probe.font = font;
  // 16차: 긴 한마디는 가운데의 띄어쓰기에서 두 줄로 나눈다. 말풍선이 좁아져 휴대전화의 세로 화면에서도 잘리지 않는다.
  const lines = splitLine(text);
  // 18h: 여백·꼬리·그림자를 줄였다(글자 둘레에 숨 쉴 만큼만). 글자 크기는 그대로다.
  const padX = 26;
  const padTop = 12;
  const padBottom = 11;
  const lineH = 62;
  const tail = 18;
  const margin = BUBBLE_BOTTOM_PX;
  const top = 6;
  const bodyH = padTop + lines.length * lineH + padBottom;
  const textW = Math.max(...lines.map((l) => probe.measureText(l).width));
  const baseW = Math.ceil(textW + padX * 2 + margin * 2);
  const baseH = Math.ceil(top + bodyH + tail + margin);
  canvas.width = Math.max(1, Math.ceil(baseW * pixelScale));
  canvas.height = Math.max(1, Math.ceil(baseH * pixelScale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  // 기준 치수로 그리되 화면에 보일 크기로 축소해 그린다(글자는 벡터로 다시 그려져 선명하다).
  ctx.scale(canvas.width / baseW, canvas.height / baseH);
  const x0 = margin;
  const x1 = baseW - margin;
  const y0 = top;
  const y1 = top + bodyH;
  const cx = baseW / 2;
  const r = Math.min(34, bodyH / 2);
  const tx = Math.min(Math.max(baseW * tailAt, x0 + r + 14), x1 - r - 18);

  // 둥근 말풍선과, 아래 가운데에서 살짝 휘어 내려가는 꼬리를 한 줄의 윤곽으로 그린다(꼬리와 몸 사이에 이음매가 없다).
  const outline = () => {
    ctx.beginPath();
    ctx.moveTo(x0 + r, y0);
    ctx.lineTo(x1 - r, y0);
    ctx.arcTo(x1, y0, x1, y0 + r, r);
    ctx.lineTo(x1, y1 - r);
    ctx.arcTo(x1, y1, x1 - r, y1, r);
    ctx.lineTo(tx + 16, y1);
    ctx.quadraticCurveTo(tx + 4, y1 + 5, tx - 1, y1 + tail);
    ctx.quadraticCurveTo(tx - 5, y1 + 7, tx - 12, y1);
    ctx.lineTo(x0 + r, y1);
    ctx.arcTo(x0, y1, x0, y1 - r, r);
    ctx.lineTo(x0, y0 + r);
    ctx.arcTo(x0, y0, x0 + r, y0, r);
    ctx.closePath();
  };
  ctx.save();
  ctx.shadowColor = "rgba(34, 56, 45, 0.22)";
  // 그림자의 흐림과 거리는 축소(ctx.scale)를 따르지 않아 직접 곱한다.
  ctx.shadowBlur = 7 * (canvas.height / baseH);
  ctx.shadowOffsetY = 3 * (canvas.height / baseH);
  ctx.fillStyle = "rgba(244, 240, 231, 0.97)";
  outline();
  ctx.fill();
  ctx.restore();
  // 산넘어산 초록의 얇은 테두리: 밝은 하늘이나 아이보리 벽 앞에서도 말풍선의 윤곽이 보이게.
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "rgba(52, 84, 67, 0.32)";
  outline();
  ctx.stroke();

  ctx.font = font;
  ctx.fillStyle = "#22382D";
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  lines.forEach((line, i) => ctx.fillText(line, cx, y0 + padTop + lineH * (i + 0.5) + 1));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  // 화면의 화소와 1:1 로 맞춰 그렸으므로 밉맵(줄인 사본)을 쓰지 않는다(쓰면 글자가 뭉개진다).
  map.generateMipmaps = false;
  map.minFilter = THREE.LinearFilter;
  map.magFilter = THREE.LinearFilter;
  return { map, aspect: baseW / baseH, heightPx: baseH, lines: lines.length, tailAt: (tx - 1) / baseW };
}
