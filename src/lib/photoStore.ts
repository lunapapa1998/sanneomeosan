/**
 * 현장 사진 보관함. 사진은 이 기기의 브라우저(IndexedDB)에만 저장하고 서버로 보내지 않는다.
 * 원본 대신 줄인 사진만 보관한다.
 */

const DB_NAME = "sanneomeosan-photos";
const STORE = "photos";
const MAX_SIDE = 1280;

/** IndexedDB를 쓸 수 없는 환경(사생활 보호 모드 등)에서는 이번 방문 동안만 기억한다. */
const memory = new Map<string, Blob>();

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = work(db.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

export async function savePhoto(id: string, blob: Blob): Promise<void> {
  memory.set(id, blob);
  try {
    await run("readwrite", (store) => store.put(blob, id));
  } catch {
    // 보관함을 쓸 수 없으면 메모리에만 둔다.
  }
}

export async function loadPhoto(id: string): Promise<Blob | null> {
  const held = memory.get(id);
  if (held) return held;
  try {
    const blob = await run<Blob | undefined>("readonly", (store) => store.get(id) as IDBRequest<Blob | undefined>);
    return blob ?? null;
  } catch {
    return null;
  }
}

export async function deletePhoto(id: string): Promise<void> {
  memory.delete(id);
  try {
    await run("readwrite", (store) => store.delete(id));
  } catch {
    // 이미 없거나 쓸 수 없는 경우.
  }
}

/** 주어진 기록들의 사진을 모두 지운다. */
export async function deletePhotos(ids: string[]): Promise<void> {
  await Promise.all(ids.map((id) => deletePhoto(id)));
}

/** 화면에 그릴 수 있는 것(영상의 한 장면, 고른 사진)을 줄여서 JPEG로 만든다. */
export function shrinkToJpeg(source: CanvasImageSource, width: number, height: number): Promise<Blob | null> {
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.resolve(null);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), "image/jpeg", 0.8));
}

/** 고른 사진 파일을 줄여서 돌려준다. 사진이 아니면 null. */
export async function shrinkFile(file: File): Promise<Blob | null> {
  if (!file.type.startsWith("image/")) return null;
  try {
    const bitmap = await createImageBitmap(file);
    const blob = await shrinkToJpeg(bitmap, bitmap.width, bitmap.height);
    bitmap.close();
    return blob;
  } catch {
    return null;
  }
}
