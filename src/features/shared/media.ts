/**
 * 건네기 전에 기기에서 사진과 소리를 손본다.
 * - 사진: 줄여서 새 JPEG로 그린다. 이 과정에서 위치정보 같은 부가 정보가 떨어져 나간다(서버도 한 번 더 걷어 낸다).
 * - 소리: 30초까지만 잘라, 압축하지 않은 WAV(모노 16비트)로 바꾼다. 어느 휴대전화에서나 재생되고,
 *   서버가 길이를 직접 잴 수 있으며, 원래 파일에 묻어 있던 정보가 남지 않는다.
 */

import { TRAVEL_LIMITS as L } from "@/lib/travel";

function draw(source: ImageBitmap, side: number, quality: number): Promise<Blob | null> {
  const scale = Math.min(1, side / Math.max(source.width, source.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(source.width * scale));
  canvas.height = Math.max(1, Math.round(source.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.resolve(null);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), "image/jpeg", quality));
}

export interface PreparedPhoto {
  photo: Blob;
  thumb: Blob;
}

/** 고른 사진을 올릴 크기로 줄인다. 사진이 아니거나 읽지 못하면 null. */
export async function preparePhoto(file: Blob): Promise<PreparedPhoto | null> {
  try {
    const bitmap = await createImageBitmap(file);
    try {
      let photo: Blob | null = null;
      // 크기 제한에 들어올 때까지 조금씩 더 줄인다.
      for (const [side, quality] of [
        [L.photoSide, 0.82],
        [L.photoSide, 0.7],
        [1280, 0.7],
        [1024, 0.6],
      ] as const) {
        photo = await draw(bitmap, side, quality);
        if (photo && photo.size <= L.photoBytes) break;
      }
      const thumb = await draw(bitmap, L.thumbSide, 0.72);
      if (!photo || !thumb || photo.size > L.photoBytes || thumb.size > L.thumbBytes) return null;
      return { photo, thumb };
    } finally {
      bitmap.close();
    }
  } catch {
    return null;
  }
}

const WAV_RATE = 22050;

function encodeWav(samples: Float32Array, rate: number): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const text = (at: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(at + i, value.charCodeAt(i));
  };
  text(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  text(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true);
  }
  return new Blob([buffer], { type: "audio/wav" });
}

type AudioContextClass = typeof AudioContext;
function contextClass(): AudioContextClass | null {
  const w = window as unknown as { AudioContext?: AudioContextClass; webkitAudioContext?: AudioContextClass };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

/** 여러 채널을 하나로 섞고 정해진 표본 수로 바꾼다(브라우저의 변환을 쓸 수 없을 때의 단순한 방법). */
function mixDown(buffer: AudioBuffer, seconds: number): Float32Array {
  const length = Math.floor(seconds * WAV_RATE);
  const out = new Float32Array(length);
  const step = buffer.sampleRate / WAV_RATE;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < length; i++) {
      const at = i * step;
      const a = Math.floor(at);
      const b = Math.min(a + 1, data.length - 1);
      out[i] += (data[a] + (data[b] - data[a]) * (at - a)) / buffer.numberOfChannels;
    }
  }
  return out;
}

export interface PreparedAudio {
  wav: Blob;
  seconds: number;
  /** 원래 소리가 30초보다 길어서 앞부분만 남겼는지. */
  trimmed: boolean;
}

/** 녹음했거나 고른 소리를 30초 이내의 WAV로 바꾼다. 이 브라우저가 읽지 못하는 형식이면 null. */
export async function prepareAudio(source: Blob): Promise<PreparedAudio | null> {
  const Context = contextClass();
  if (!Context) return null;
  const context = new Context();
  try {
    const decoded = await context.decodeAudioData(await source.arrayBuffer());
    if (!decoded.duration || !Number.isFinite(decoded.duration)) return null;
    const seconds = Math.min(decoded.duration, L.audioSeconds);
    let samples: Float32Array;
    try {
      const offline = new OfflineAudioContext(1, Math.floor(seconds * WAV_RATE), WAV_RATE);
      const node = offline.createBufferSource();
      node.buffer = decoded;
      node.connect(offline.destination);
      node.start();
      samples = (await offline.startRendering()).getChannelData(0);
    } catch {
      samples = mixDown(decoded, seconds);
    }
    if (samples.length < WAV_RATE / 2) return null;
    return { wav: encodeWav(samples, WAV_RATE), seconds: samples.length / WAV_RATE, trimmed: decoded.duration > L.audioSeconds + 0.05 };
  } catch {
    return null;
  } finally {
    void context.close();
  }
}

/** 이 브라우저에서 바로 녹음할 수 있는지. 안 되면 파일 고르기만 보여 준다. */
export function canRecord(): boolean {
  return typeof window !== "undefined" && typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;
}

/** 이 브라우저가 녹음할 수 있는 형식 가운데 하나를 고른다. */
export function recordingType(): string | undefined {
  for (const type of ["audio/webm;codecs=opus", "audio/mp4", "audio/webm", "audio/ogg;codecs=opus"]) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return undefined;
}
