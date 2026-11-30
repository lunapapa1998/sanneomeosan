import "server-only";

import { ALBUM_FILES as F, ALBUM_LIMIT, ALBUM_SPACES, POSTCARD_MESSAGE_MAX, POSTCARD_SHOW_DAYS, SEASONS, type AlbumPhoto, type AlbumSpace, type Season } from "@/lib/album";
import { TRAVEL_LIMITS, type TravelPost } from "@/lib/travel";
import { cleanJpeg } from "./media";
import { adminClient } from "./supabase";
import { seoulDay, TravelError } from "./travel";

/**
 * 18차 후속: 나의 여행 사진첩과 사진 우체통의 새 엽서(서버만 쓰는 코드).
 * 표 travel_album 과 저장소 travel-album 은 기존 공동 콘텐츠(travel_posts, travel-media)와 따로 있다. 기존 게시물·정리 작업은 그대로다.
 * 데이터베이스가 한 사람의 사진 수(10장)와 시각을 지키고(travel_album_guard), 서버는 파일과 내용을 확인해 넣는다.
 */

export const ALBUM_BUCKET = "travel-album";

interface AlbumRow {
  id: string;
  owner_id: string;
  space: AlbumSpace;
  place: string;
  season: Season;
  created_at: string;
  uploaded_at: string | null;
  photo_path: string | null;
  thumbnail_path: string | null;
  posted_at: string | null;
  message: string | null;
  nickname: string | null;
  hidden_at: string | null;
}

const SIGNED_FOR = 60 * 60;
const SHOW_MS = POSTCARD_SHOW_DAYS * 24 * 3600_000;
/** 파일을 올리는 중인 줄을 기다리는 시간. 데이터베이스의 10분과 같다(그 뒤로는 수에 들지 않고 정리된다). */
const PENDING_MS = 10 * 60_000;
const PUBLIC_LIMIT = 60;

/** 표가 아직 없을 때(운영에 SQL 을 실행하기 전): 사진첩만 쉬고 나머지는 그대로 쓴다. */
function unavailable(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return error.code === "42P01" || error.code === "PGRST205" || (/travel_album/.test(error.message ?? "") && /does not exist|schema cache/.test(error.message ?? ""));
}

function fail(error: { code?: string; message?: string } | null): never {
  if (unavailable(error)) throw new TravelError("album_unavailable", 503);
  throw new TravelError("server", 500);
}

function clean(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  const text = value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
  if (text.length > max) throw new TravelError("invalid");
  return text;
}

function showing(row: AlbumRow, now = Date.now()): boolean {
  return !!row.posted_at && !row.hidden_at && Date.parse(row.posted_at) > now - SHOW_MS;
}

async function signed(rows: AlbumRow[]): Promise<Map<string, string>> {
  const paths = rows.flatMap((r) => [r.photo_path, r.thumbnail_path]).filter((p): p is string => !!p);
  const urls = new Map<string, string>();
  if (paths.length === 0) return urls;
  const { data } = await adminClient().storage.from(ALBUM_BUCKET).createSignedUrls(paths, SIGNED_FOR);
  for (const item of data ?? []) if (item.path && item.signedUrl) urls.set(item.path, item.signedUrl);
  return urls;
}

async function toPhotos(rows: AlbumRow[]): Promise<AlbumPhoto[]> {
  const urls = await signed(rows);
  const now = Date.now();
  return rows.map((r) => ({
    id: r.id,
    space: r.space,
    place: r.place,
    season: r.season,
    takenOn: seoulDay(r.created_at),
    photoUrl: r.photo_path ? (urls.get(r.photo_path) ?? null) : null,
    thumbUrl: r.thumbnail_path ? (urls.get(r.thumbnail_path) ?? null) : null,
    postcard:
      r.posted_at && r.message && r.nickname
        ? {
            message: r.message,
            nickname: r.nickname,
            postedOn: seoulDay(r.posted_at),
            showUntil: seoulDay(new Date(Date.parse(r.posted_at) + SHOW_MS).toISOString()),
            showing: showing(r, now),
            hidden: !!r.hidden_at,
          }
        : null,
  }));
}

/** 공개 전시에 내어 주는 모양(예전 사진 우체통과 같은 TravelPost). 주인의 번호는 빠지고, 내 것인지만 알려 준다. */
async function toPostcards(rows: AlbumRow[], viewer: string | null): Promise<TravelPost[]> {
  const urls = await signed(rows);
  return rows.map((r) => {
    const until = new Date(Date.parse(r.posted_at!) + SHOW_MS).toISOString();
    return {
      id: r.id,
      kind: "postcard",
      nickname: r.nickname ?? "",
      body: r.message ?? "",
      category: null,
      // 찍은 날을 "만난 날"로 보여 준다(예전 엽서의 방문일 자리).
      visitedOn: seoulDay(r.created_at),
      area: r.place,
      bookTitle: null,
      bookAuthor: null,
      quote: null,
      lockColor: null,
      createdOn: seoulDay(r.posted_at!),
      createdAt: r.posted_at!,
      expiresOn: seoulDay(until),
      expiresAt: until,
      photoUrl: r.photo_path ? (urls.get(r.photo_path) ?? null) : null,
      thumbUrl: r.thumbnail_path ? (urls.get(r.thumbnail_path) ?? null) : null,
      audioUrl: null,
      audioSeconds: null,
      mine: !!viewer && r.owner_id === viewer,
      source: "album",
      place: r.place,
      season: r.season,
    };
  });
}

/** 한 장을 파일과 함께 지운다. 파일을 먼저 지우고 사라진 것을 확인한 뒤 줄을 지운다(파일만 남지 않게). 신고는 줄과 함께 지워진다. */
async function purgeOne(row: Pick<AlbumRow, "id" | "owner_id">): Promise<boolean> {
  const db = adminClient();
  const store = db.storage.from(ALBUM_BUCKET);
  // 파일 경로에는 사진 번호만 쓴다(공개 주소에 주인의 번호가 드러나지 않게).
  const folder = row.id;
  try {
    const listed = await store.list(folder, { limit: 20 });
    if (listed.error) return false;
    const names = (listed.data ?? []).map((f) => `${folder}/${f.name}`);
    if (names.length > 0) {
      const removed = await store.remove(names);
      if (removed.error) return false;
      const again = await store.list(folder, { limit: 20 });
      if (again.error || (again.data ?? []).length > 0) return false;
    }
    const gone = await db.from("travel_album").delete().eq("id", row.id);
    return !gone.error;
  } catch {
    return false;
  }
}

/** 파일을 올리다 멈춘 줄(올린 시각이 비고 10분이 지난 줄)을 지운다. owner 를 주면 그 사람 것만. */
async function purgeStale(owner?: string): Promise<{ found: number; removed: number }> {
  const db = adminClient();
  let query = db
    .from("travel_album")
    .select("id,owner_id")
    .is("uploaded_at", null)
    .lt("created_at", new Date(Date.now() - PENDING_MS).toISOString())
    .order("created_at", { ascending: true })
    .limit(100);
  if (owner) query = query.eq("owner_id", owner);
  const found = await query;
  if (found.error) fail(found.error);
  let removed = 0;
  for (const row of found.data ?? []) if (await purgeOne(row)) removed++;
  return { found: (found.data ?? []).length, removed };
}

/** 내 사진첩(올리기를 마친 것만, 최근 것부터). */
export async function listAlbum(owner: string): Promise<{ photos: AlbumPhoto[]; limit: number }> {
  const found = await adminClient()
    .from("travel_album")
    .select("*")
    .eq("owner_id", owner)
    .not("uploaded_at", "is", null)
    .order("created_at", { ascending: false })
    .limit(ALBUM_LIMIT + 5);
  if (found.error) fail(found.error);
  return { photos: await toPhotos((found.data ?? []) as AlbumRow[]), limit: ALBUM_LIMIT };
}

async function jpegOf(value: FormDataEntryValue | null, maxBytes: number, maxSide: number): Promise<Uint8Array> {
  if (!value || typeof value === "string" || value.size === 0) throw new TravelError("photo");
  if (value.size > maxBytes) throw new TravelError("photo");
  const clean = cleanJpeg(new Uint8Array(await value.arrayBuffer()));
  if (!clean || Math.max(clean.width, clean.height) > maxSide || clean.width < 16 || clean.height < 16) throw new TravelError("photo");
  return clean.bytes;
}

/**
 * 사진첩에 한 장을 넣는다. 수는 데이터베이스가 센다(가득 차면 album_full).
 * 순서: 사진 확인 → 멈춘 줄 정리 → 줄 만들기(수 확인) → 파일 올리기 → 경로 적기. 올리다 실패하면 파일과 줄을 바로 지운다.
 */
export async function saveToAlbum(owner: string, form: FormData): Promise<AlbumPhoto> {
  const space = form.get("space");
  const season = form.get("season");
  if (typeof space !== "string" || !(ALBUM_SPACES as readonly string[]).includes(space)) throw new TravelError("invalid");
  if (typeof season !== "string" || !(SEASONS as readonly string[]).includes(season)) throw new TravelError("invalid");
  const place = clean(form.get("place"), 40);
  if (!place) throw new TravelError("invalid");
  const photo = await jpegOf(form.get("photo"), F.photoBytes, F.photoSide);
  const thumb = await jpegOf(form.get("thumb"), F.thumbBytes, F.thumbSide);

  await purgeStale(owner);
  const db = adminClient();
  const created = await db.from("travel_album").insert({ owner_id: owner, space, place, season }).select("*").single();
  if (created.error || !created.data) {
    if (created.error?.message?.includes("travel_album_full")) throw new TravelError("album_full", 409);
    fail(created.error);
  }
  const row = created.data as AlbumRow;
  const folder = row.id;
  try {
    const store = db.storage.from(ALBUM_BUCKET);
    const a = await store.upload(`${folder}/photo.jpg`, photo, { contentType: "image/jpeg", upsert: true });
    const b = await store.upload(`${folder}/thumb.jpg`, thumb, { contentType: "image/jpeg", upsert: true });
    if (a.error || b.error) throw new TravelError("server", 500);
    const saved = await db
      .from("travel_album")
      .update({ photo_path: `${folder}/photo.jpg`, thumbnail_path: `${folder}/thumb.jpg` })
      .eq("id", row.id)
      .select("*")
      .single();
    if (saved.error || !saved.data) throw new TravelError("server", 500);
    return (await toPhotos([saved.data as AlbumRow]))[0];
  } catch (error) {
    // 반쯤 올라간 것은 남기지 않는다. 지우지 못하면 10분 뒤 다음 넣기나 정리가 다시 지운다.
    await purgeOne(row);
    throw error instanceof TravelError ? error : new TravelError("server", 500);
  }
}

async function ownRow(id: string, user: string, admin = false): Promise<AlbumRow> {
  const found = await adminClient().from("travel_album").select("*").eq("id", id).maybeSingle();
  if (found.error) fail(found.error);
  if (!found.data) throw new TravelError("not_found", 404);
  const row = found.data as AlbumRow;
  if (!admin && row.owner_id !== user) throw new TravelError("forbidden", 403);
  return row;
}

/** 사진을 지운다(주인 또는 관리자). 엽서로 넣었던 것이면 공개 전시에서도 함께 사라진다. */
export async function deleteAlbumPhoto(id: string, user: string, admin: boolean): Promise<void> {
  const row = await ownRow(id, user, admin);
  if (!(await purgeOne(row))) throw new TravelError("server", 500);
}

/** 우체통 앞에서 사진 한 장을 엽서로 넣는다. 사전 승인 없이 바로 공개된다(신고와 사후 내림). */
export async function postCard(id: string, owner: string, body: { message?: unknown; nickname?: unknown }): Promise<AlbumPhoto> {
  const row = await ownRow(id, owner);
  if (!row.uploaded_at) throw new TravelError("not_found", 404);
  if (row.hidden_at) throw new TravelError("hidden", 409);
  const message = clean(body.message, POSTCARD_MESSAGE_MAX);
  const nickname = clean(body.nickname, TRAVEL_LIMITS.nickname);
  if (!message || !nickname) throw new TravelError("invalid");
  // 넣은 시각은 데이터베이스가 now() 로 적는다(여기서 보내는 값은 "지금 넣음"의 표시일 뿐이다).
  const saved = await adminClient()
    .from("travel_album")
    .update({ posted_at: new Date().toISOString(), message, nickname })
    .eq("id", id)
    .eq("owner_id", owner)
    .select("*")
    .single();
  if (saved.error || !saved.data) {
    if (saved.error?.message?.includes("travel_album_hidden")) throw new TravelError("hidden", 409);
    fail(saved.error);
  }
  return (await toPhotos([saved.data as AlbumRow]))[0];
}

/** 엽서의 공개를 취소한다. 사진은 사진첩에 남는다. */
export async function unpostCard(id: string, owner: string): Promise<AlbumPhoto> {
  await ownRow(id, owner);
  const saved = await adminClient()
    .from("travel_album")
    .update({ posted_at: null, message: null, nickname: null })
    .eq("id", id)
    .eq("owner_id", owner)
    .select("*")
    .single();
  if (saved.error || !saved.data) fail(saved.error);
  return (await toPhotos([saved.data as AlbumRow]))[0];
}

/** 공개 전시에 걸린 새 엽서(넣은 지 7일 안, 운영자가 내리지 않은 것). 표가 아직 없으면 빈 목록. */
export async function listPostcards(viewer: string | null): Promise<TravelPost[]> {
  const found = await adminClient()
    .from("travel_album")
    .select("*")
    .not("posted_at", "is", null)
    .is("hidden_at", null)
    .gt("posted_at", new Date(Date.now() - SHOW_MS).toISOString())
    .order("posted_at", { ascending: false })
    .limit(PUBLIC_LIMIT);
  if (found.error) {
    if (unavailable(found.error)) return [];
    throw new TravelError("server", 500);
  }
  return toPostcards((found.data ?? []) as AlbumRow[], viewer);
}

export async function reportCard(id: string, reporter: string, body: { reason?: unknown }): Promise<void> {
  const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 300) : "";
  if (!reason) throw new TravelError("invalid");
  const db = adminClient();
  const found = await db.from("travel_album").select("*").eq("id", id).maybeSingle();
  if (found.error) fail(found.error);
  if (!found.data || !showing(found.data as AlbumRow)) throw new TravelError("not_found", 404);
  const since = new Date(Date.now() - 86400_000).toISOString();
  const count = await db.from("travel_album_reports").select("id", { count: "exact", head: true }).eq("reporter_id", reporter).gt("created_at", since);
  if ((count.count ?? 0) >= 10) throw new TravelError("too_many", 429);
  const saved = await db.from("travel_album_reports").insert({ album_id: id, reporter_id: reporter, reason });
  // 같은 사람이 같은 엽서를 두 번 신고하면 이미 받은 것으로 본다.
  if (saved.error && saved.error.code !== "23505") throw new TravelError("server", 500);
}

/** 관리자 화면: 신고된 엽서(먼저), 공개 중인 엽서, 운영자가 내린 엽서, 사진첩 전체의 수. 표가 없으면 null. */
export async function adminAlbumOverview() {
  const db = adminClient();
  const since = new Date(Date.now() - SHOW_MS).toISOString();
  const [reports, live, hidden, total] = await Promise.all([
    db.from("travel_album_reports").select("album_id,reason,created_at").is("resolved_at", null).order("created_at", { ascending: true }).limit(200),
    db.from("travel_album").select("*").not("posted_at", "is", null).is("hidden_at", null).gt("posted_at", since).order("posted_at", { ascending: false }).limit(100),
    db.from("travel_album").select("*").not("hidden_at", "is", null).order("hidden_at", { ascending: false }).limit(50),
    db.from("travel_album").select("id", { count: "exact", head: true }),
  ]);
  if (unavailable(reports.error) || unavailable(live.error)) return null;
  if (reports.error || live.error || hidden.error || total.error) throw new TravelError("server", 500);
  const reasons = new Map<string, string[]>();
  for (const r of reports.data ?? []) reasons.set(r.album_id, [...(reasons.get(r.album_id) ?? []), r.reason]);
  // 신고됐지만 7일이 지나 목록에서 빠진 엽서도 운영자가 볼 수 있게 따로 읽는다.
  const liveRows = (live.data ?? []) as AlbumRow[];
  const missing = [...reasons.keys()].filter((id) => !liveRows.some((r) => r.id === id));
  const extra = missing.length > 0 ? await db.from("travel_album").select("*").in("id", missing) : { data: [], error: null };
  if (extra.error) throw new TravelError("server", 500);
  const rows = [...liveRows, ...((extra.data ?? []) as AlbumRow[])];
  const cards = await toPostcards(rows.filter((r) => r.posted_at), null);
  const withReasons = cards.map((c) => ({ ...c, reports: reasons.get(c.id) ?? [] }));
  const hiddenCards = await toPostcards(((hidden.data ?? []) as AlbumRow[]).filter((r) => r.posted_at), null);
  return {
    reported: withReasons.filter((c) => c.reports.length > 0),
    showing: withReasons.filter((c) => c.reports.length === 0),
    hidden: hiddenCards.map((c) => ({ ...c, reports: [] as string[] })),
    photos: total.count ?? 0,
  };
}

/** 관리자의 사후 조치: 공개 내리기(hide), 신고만 닫기(dismiss), 사진까지 지우기(delete). */
export async function adminAlbumAct(id: string, action: string): Promise<void> {
  const db = adminClient();
  const now = new Date().toISOString();
  if (action === "delete") {
    const row = await ownRow(id, "", true);
    if (!(await purgeOne(row))) throw new TravelError("server", 500);
    return;
  }
  if (action === "hide") {
    // 내린 시각은 데이터베이스가 적고, 한 번 내린 엽서는 다시 공개되지 않는다.
    const saved = await db.from("travel_album").update({ hidden_at: now }).eq("id", id).select("id").maybeSingle();
    if (saved.error) fail(saved.error);
    if (!saved.data) throw new TravelError("not_found", 404);
  } else if (action !== "dismiss") {
    throw new TravelError("invalid");
  }
  await db.from("travel_album_reports").update({ resolved_at: now }).eq("album_id", id).is("resolved_at", null);
}

/** 정리: 올리다 멈춘 줄만 지운다. 사진첩의 사진은 시간이 지나도 지우지 않는다(지시 21-5). */
export async function cleanupAlbum(): Promise<{ found: number; removed: number } | null> {
  try {
    return await purgeStale();
  } catch (error) {
    if (error instanceof TravelError && error.code === "album_unavailable") return null;
    throw error;
  }
}
