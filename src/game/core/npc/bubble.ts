import * as THREE from "three";

/**
 * 남산골 밤주먹의 머리 위에 뜨는 작은 말풍선 그림(화면 가운데의 창이 아니다).
 * 18차 디자인 보완: 대화 창(.squirrel-talk)과 같은 아이보리 바탕·짙은 초록 글자·본문 글꼴을 쓰고,
 * 은은한 그림자와 얇은 초록 테두리, 부드럽게 휘어 날다람쥐를 가리키는 꼬리로 다듬었다.
 * 글자의 크기는 한 줄이든 두 줄이든 같다(두 줄이면 말풍선이 그만큼 커진다). 예전에는 두 줄이면 글자가 작아졌다.
 */

/** 예전 한 줄 말풍선 그림의 높이(픽셀). 이 높이가 세계 단위의 bubbleH 에 맞도록 크기를 잰다(한 줄 글자 크기를 예전과 같게). */
export const BUBBLE_REF_PX = 128;
/** 그림 아래의 그림자 여백(픽셀). 꼬리 끝이 이만큼 위에 있다. */
export const BUBBLE_BOTTOM_PX = 14;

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
  /** 그림의 높이(픽셀). BUBBLE_REF_PX 와 견주어 세계 단위의 높이를 정한다. */
  heightPx: number;
  /** 줄 수(1 또는 2). */
  lines: number;
}

/**
 * 세계 단위로 바꿀 때의 배율. 두 줄 말풍선은 조금(15%) 줄인다: 글자는 예전 두 줄보다 크게 보이면서,
 * 휴대전화의 좁은 화면에서 말풍선이 풍경을 너무 많이 가리지 않게 한다.
 */
export function bubbleScale(lines: number): number {
  return lines > 1 ? 0.85 : 1;
}

export function drawBubble(text: string): BubbleImage | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  const probe = canvas.getContext("2d");
  if (!probe) return null;
  const family = getComputedStyle(document.documentElement).getPropertyValue("--font-sans-kr").trim() || "sans-serif";
  const font = `500 52px ${family}`;
  probe.font = font;
  // 16차: 긴 한마디는 가운데의 띄어쓰기에서 두 줄로 나눈다. 말풍선이 좁아져 휴대전화의 세로 화면에서도 잘리지 않는다.
  const lines = splitLine(text);
  const padX = 40;
  const padTop = 22;
  const padBottom = 20;
  const lineH = 64;
  const tail = 26;
  const margin = BUBBLE_BOTTOM_PX;
  const top = 8;
  const bodyH = padTop + lines.length * lineH + padBottom;
  const textW = Math.max(...lines.map((l) => probe.measureText(l).width));
  canvas.width = Math.ceil(textW + padX * 2 + margin * 2);
  canvas.height = Math.ceil(top + bodyH + tail + margin);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const x0 = margin;
  const x1 = canvas.width - margin;
  const y0 = top;
  const y1 = top + bodyH;
  const cx = canvas.width / 2;
  const r = Math.min(44, bodyH / 2);

  // 둥근 말풍선과, 아래 가운데에서 살짝 휘어 내려가는 꼬리를 한 줄의 윤곽으로 그린다(꼬리와 몸 사이에 이음매가 없다).
  const outline = () => {
    ctx.beginPath();
    ctx.moveTo(x0 + r, y0);
    ctx.lineTo(x1 - r, y0);
    ctx.arcTo(x1, y0, x1, y0 + r, r);
    ctx.lineTo(x1, y1 - r);
    ctx.arcTo(x1, y1, x1 - r, y1, r);
    ctx.lineTo(cx + 22, y1);
    ctx.quadraticCurveTo(cx + 6, y1 + 6, cx - 1, y1 + tail);
    ctx.quadraticCurveTo(cx - 6, y1 + 9, cx - 16, y1);
    ctx.lineTo(x0 + r, y1);
    ctx.arcTo(x0, y1, x0, y1 - r, r);
    ctx.lineTo(x0, y0 + r);
    ctx.arcTo(x0, y0, x0 + r, y0, r);
    ctx.closePath();
  };
  ctx.save();
  ctx.shadowColor = "rgba(34, 56, 45, 0.28)";
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = "rgba(244, 240, 231, 0.98)";
  outline();
  ctx.fill();
  ctx.restore();
  // 산넘어산 초록의 얇은 테두리: 밝은 하늘이나 아이보리 벽 앞에서도 말풍선의 윤곽이 보이게.
  ctx.lineWidth = 3;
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
  map.anisotropy = 4;
  return { map, aspect: canvas.width / canvas.height, heightPx: canvas.height, lines: lines.length };
}
