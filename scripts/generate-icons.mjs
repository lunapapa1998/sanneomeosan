// PWA 아이콘 만들기: public/icons/icon.svg 하나에서 필요한 PNG를 뽑는다.
// 실행: node scripts/generate-icons.mjs
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(root, "public", "icons");
const svg = await readFile(path.join(dir, "icon.svg"));

const plain = [
  ["icon-192.png", 192],
  ["icon-512.png", 512],
  ["apple-touch-icon.png", 180],
];
for (const [name, size] of plain) {
  await sharp(svg, { density: 300 }).resize(size, size).png().toFile(path.join(dir, name));
  console.log("만듦:", name);
}

// 마스크형 아이콘은 가장자리가 잘려도 그림이 남도록 안쪽에 여백을 둔다.
const inner = await sharp(svg, { density: 300 }).resize(410, 410).png().toBuffer();
await sharp({ create: { width: 512, height: 512, channels: 4, background: "#CFE2E6" } })
  .composite([{ input: inner, gravity: "centre" }])
  .png()
  .toFile(path.join(dir, "icon-maskable-512.png"));
console.log("만듦: icon-maskable-512.png");
