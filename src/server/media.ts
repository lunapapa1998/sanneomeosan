import "server-only";

/**
 * 올라온 사진과 소리를 서버에서 다시 확인한다. 브라우저가 보낸 형식 이름은 믿지 않고 내용을 직접 읽는다.
 */

export interface CleanJpeg {
  bytes: Uint8Array;
  width: number;
  height: number;
}

/**
 * JPEG가 맞는지 확인하고, 위치정보가 들어갈 수 있는 부가 정보(EXIF·XMP 등)와 주석을 걷어 낸다.
 * 그림 자체(압축된 화소)는 건드리지 않는다. JPEG가 아니거나 망가졌으면 null.
 */
export function cleanJpeg(input: Uint8Array): CleanJpeg | null {
  if (input.length < 4 || input[0] !== 0xff || input[1] !== 0xd8) return null;
  const parts: Uint8Array[] = [input.subarray(0, 2)];
  let at = 2;
  let width = 0;
  let height = 0;
  while (at + 4 <= input.length) {
    if (input[at] !== 0xff) return null;
    // 표식 앞의 채움 바이트는 건너뛴다.
    while (input[at + 1] === 0xff && at + 2 < input.length) at++;
    const marker = input[at + 1];
    if (marker === 0xda) {
      // 여기부터 끝까지가 그림 데이터다.
      if (!width || !height) return null;
      parts.push(input.subarray(at));
      const size = parts.reduce((sum, p) => sum + p.length, 0);
      const bytes = new Uint8Array(size);
      let offset = 0;
      for (const p of parts) {
        bytes.set(p, offset);
        offset += p.length;
      }
      return { bytes, width, height };
    }
    if (marker === 0xd9 || marker === 0x00) return null;
    const length = (input[at + 2] << 8) | input[at + 3];
    if (length < 2 || at + 2 + length > input.length) return null;
    // 크기 정보(SOF). C4·C8·CC 는 다른 용도다.
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      height = (input[at + 5] << 8) | input[at + 6];
      width = (input[at + 7] << 8) | input[at + 8];
    }
    // APP1~APP13, APP15(EXIF, XMP, 위치, 기기 정보 등)와 주석은 버린다. APP0(JFIF)과 APP14(색 변환 정보)는 그림을 읽는 데 필요하다.
    const drop = (marker >= 0xe1 && marker <= 0xed) || marker === 0xef || marker === 0xfe;
    if (!drop) parts.push(input.subarray(at, at + 2 + length));
    at += 2 + length;
  }
  return null;
}

export interface WavInfo {
  seconds: number;
  sampleRate: number;
  channels: number;
}

/**
 * 소리는 브라우저가 미리 WAV(압축하지 않은 16비트)로 바꿔서 보낸다. 그래서 서버가 길이를 직접 잴 수 있고,
 * 파일에 묻어 있던 기기·위치 정보도 남지 않는다. 이 함수는 그 약속대로인지 확인한다.
 * 소리 데이터 말고 다른 덩어리가 섞여 있으면 받지 않는다.
 */
export function readWav(input: Uint8Array): WavInfo | null {
  if (input.length < 44) return null;
  const text = (from: number) => String.fromCharCode(input[from], input[from + 1], input[from + 2], input[from + 3]);
  const view = new DataView(input.buffer, input.byteOffset, input.byteLength);
  if (text(0) !== "RIFF" || text(8) !== "WAVE" || text(12) !== "fmt " || text(36) !== "data") return null;
  if (view.getUint32(16, true) !== 16 || view.getUint16(20, true) !== 1) return null;
  const channels = view.getUint16(22, true);
  const sampleRate = view.getUint32(24, true);
  const bits = view.getUint16(34, true);
  const dataBytes = view.getUint32(40, true);
  if (channels !== 1 || bits !== 16 || sampleRate < 8000 || sampleRate > 48000) return null;
  if (dataBytes === 0 || dataBytes !== input.length - 44) return null;
  return { seconds: dataBytes / (sampleRate * 2), sampleRate, channels };
}
