import "server-only";

import {
  FEEDBACK_PLACES,
  FEEDBACK_TOPICS,
  FEEDBACK_UNREAD_MAX,
  LOCK_COLORS,
  TRAVEL_KINDS,
  TRAVEL_LIMITS as L,
  type ForestCategory,
  type SharedKind,
  type TravelKind,
  type TravelPost,
  type TravelStatus,
} from "@/lib/travel";
import { cleanJpeg, readWav } from "./media";
import { cleanupFilter, KEEP_DAYS, STALE_DRAFT_MS } from "./retention";
import { adminClient, BUCKET } from "./supabase";

/**
 * 공동 콘텐츠의 서버 처리: 등록, 열람, 삭제, 신고, 검수, 만료 정리.
 * 네 종류가 같은 표와 같은 저장소, 같은 규칙을 쓴다.
 */

/** 표의 한 줄. 화면에 내어 줄 때는 toPost 로 필요한 것만 고른다. */
export interface Row {
  id: string;
  author_id: string;
  kind: TravelKind;
  status: "draft" | "pending" | "approved" | "hidden" | "deleting";
  nickname: string;
  body: string;
  category: ForestCategory | null;
  visited_on: string | null;
  area: string | null;
  book_title: string | null;
  book_author: string | null;
  quote: string | null;
  lock_color: string | null;
  photo_path: string | null;
  thumbnail_path: string | null;
  audio_path: string | null;
  audio_seconds: number | null;
  created_at: string;
  expires_at: string | null;
  reviewed_at: string | null;
  delete_requested_at: string | null;
  cleanup_attempts: number;
  last_cleanup_at: string | null;
}

const SIGNED_FOR = 60 * 60;
const FEED_LIMIT = 60;

export class TravelError extends Error {
  constructor(
    public code: string,
    public status = 400,
  ) {
    super(code);
  }
}

function clean(value: FormDataEntryValue | null, max: number): string {
  if (typeof value !== "string") return "";
  // 보이지 않는 제어 문자를 걷어 내고 앞뒤 공백을 없앤다.
  const text = value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim();
  if (text.length > max) throw new TravelError("invalid");
  return text;
}

/** 서울 기준 오늘 날짜(YYYY-MM-DD). */
function today(): string {
  return new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
}

function visitedOn(value: FormDataEntryValue | null): string {
  const text = typeof value === "string" ? value : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || Number.isNaN(Date.parse(text))) throw new TravelError("invalid");
  const earliest = new Date(Date.now() - 366 * 86400_000).toISOString().slice(0, 10);
  if (text > today() || text < earliest) throw new TravelError("invalid");
  return text;
}

async function bytesOf(value: FormDataEntryValue | null, max: number, code: string): Promise<Uint8Array | null> {
  if (!value || typeof value === "string") return null;
  if (value.size === 0) return null;
  if (value.size > max) throw new TravelError(code);
  return new Uint8Array(await value.arrayBuffer());
}

/** 화면에 내어 주는 모양으로 바꾼다. 글쓴이 번호와 관리용 값은 빠진다. */
export async function toPosts(rows: Row[], viewer: string | null): Promise<TravelPost[]> {
  const paths = rows.flatMap((r) => [r.photo_path, r.thumbnail_path, r.audio_path]).filter((p): p is string => !!p);
  const urls = new Map<string, string>();
  if (paths.length > 0) {
    const { data } = await adminClient().storage.from(BUCKET).createSignedUrls(paths, SIGNED_FOR);
    for (const item of data ?? []) if (item.path && item.signedUrl) urls.set(item.path, item.signedUrl);
  }
  const url = (path: string | null) => (path ? (urls.get(path) ?? null) : null);
  return rows.map((r) => {
    const mine = !!viewer && r.author_id === viewer;
    const expiry = expiryOf(r);
    const post: TravelPost = {
      id: r.id,
      kind: r.kind,
      nickname: r.nickname,
      body: r.body,
      category: r.category,
      visitedOn: r.visited_on,
      area: r.area,
      bookTitle: r.book_title,
      bookAuthor: r.book_author,
      quote: r.quote,
      lockColor: r.lock_color,
      createdOn: seoulDay(r.created_at),
      createdAt: r.created_at,
      ...(r.kind === "feedback" ? { reviewedAt: r.reviewed_at } : {}),
      expiresOn: expiry ? seoulDay(expiry) : null,
      expiresAt: expiry,
      photoUrl: url(r.photo_path),
      thumbUrl: url(r.thumbnail_path),
      audioUrl: url(r.audio_path),
      audioSeconds: r.audio_seconds === null ? null : Number(r.audio_seconds),
      mine,
    };
    if (mine && (r.status === "pending" || r.status === "approved" || r.status === "hidden")) post.status = r.status as TravelStatus;
    return post;
  });
}

const KEEP_MS = KEEP_DAYS * 24 * 3600_000;

/**
 * 서버에서 사라지는 시각.
 * 숲의 발견과 사진 우체통은 데이터베이스가 매긴 만료 시각을 쓴다.
 * 책갈피와 자물쇠는 데이터베이스가 만료 시각을 비워 두므로, 건넨 때부터 7일을 여기서 센다(10차).
 * 17차 검토: 의견의 만료 시각은 데이터베이스가 매긴 값 그대로다(확인 전: 보낸 때부터 90일, 확인 뒤: 확인한 때부터 7일).
 * 건넨 때로 대신 세지 않는다(supabase/migrations/20261130120000_…, src/server/retention.ts).
 */
function expiryOf(row: { kind: string; expires_at: string | null; created_at: string }): string | null {
  if (row.kind === "feedback") return row.expires_at;
  return row.expires_at ?? new Date(Date.parse(row.created_at) + KEEP_MS).toISOString();
}

/**
 * ISO 시각을 서울 날짜(YYYY-MM-DD)로. 17차 검토: 예전에는 세계 표준시(UTC) 날짜를 잘라 써서, 서울 시각 0~9시의 글이
 * 하루 전 날짜로 보였다. 서울은 일광 절약 시간이 없어 9시간을 더하면 된다.
 */
export function seoulDay(iso: string): string {
  return new Date(Date.parse(iso) + 9 * 3600_000).toISOString().slice(0, 10);
}

/** "아직 보관 기간 안"을 뜻하는 조건. now 는 지금, weekAgo 는 7일 전. */
function alive(now: string, weekAgo: string): string {
  return `expires_at.gt."${now}",and(expires_at.is.null,created_at.gt."${weekAgo}")`;
}

/** 공개된 것과(보관 기간 7일이 지난 것은 뺀다), 보는 사람이 남긴 것. */
export async function listPosts(kind: SharedKind, viewer: string | null): Promise<TravelPost[]> {
  // 17차: 의견은 공개되지 않는다. 공개 조회 경로가 먼저 거절하지만, 여기서도 한 번 더 막는다(관리자 화면만 읽는다).
  if ((kind as TravelKind) === "feedback") throw new TravelError("invalid");
  const db = adminClient();
  const now = new Date().toISOString();
  const weekAgo = new Date(Date.now() - KEEP_MS).toISOString();
  const open = db
    .from("travel_posts")
    .select("*")
    .eq("kind", kind)
    .eq("status", "approved")
    .or(alive(now, weekAgo))
    .order("created_at", { ascending: false })
    .limit(FEED_LIMIT);
  const own = viewer
    ? db
        .from("travel_posts")
        .select("*")
        .eq("kind", kind)
        .eq("author_id", viewer)
        .in("status", ["pending", "hidden"])
        .or(alive(now, weekAgo))
        .order("created_at", { ascending: false })
        .limit(20)
    : null;
  const [a, b] = await Promise.all([open, own]);
  if (a.error || b?.error) throw new TravelError("server", 500);
  return toPosts([...((b?.data ?? []) as Row[]), ...((a.data ?? []) as Row[])], viewer);
}

/**
 * 새 게시물을 받는다. 내용과 파일을 모두 서버에서 다시 확인하고, 검수 대기 상태로 저장한다.
 * 공개는 관리자가 승인한 뒤에 된다.
 */
export async function createPost(author: string, form: FormData): Promise<TravelPost> {
  const kind = form.get("kind");
  if (typeof kind !== "string" || !TRAVEL_KINDS.includes(kind as TravelKind)) throw new TravelError("invalid");
  // 18차 후속(지시 17·20): 사진 우체통은 바깥의 실물 사진을 받지 않는다. 엽서는 나의 여행 사진첩(산넘어산 안에서 찍은 사진)으로만
  // 우체통 앞에서 넣는다(src/server/album.ts). 예전에 건넨 엽서와 그 검수·만료 정리는 그대로다.
  if (kind === "postcard") throw new TravelError("closed", 410);
  if (form.get("consent") !== "yes") throw new TravelError("consent");
  const nickname = clean(form.get("nickname"), L.nickname);
  if (!nickname) throw new TravelError("invalid");

  const row: Record<string, unknown> = { author_id: author, kind, status: "draft", nickname, consent_at: new Date().toISOString() };
  let photo: Uint8Array | null = null;
  let thumb: Uint8Array | null = null;
  let audio: Uint8Array | null = null;
  let audioSeconds: number | null = null;

  if (kind === "forest" || kind === "postcard") {
    row.body = clean(form.get("body"), L.story);
    row.visited_on = visitedOn(form.get("visitedOn"));
    const rawPhoto = await bytesOf(form.get("photo"), L.photoBytes, "photo");
    const rawThumb = await bytesOf(form.get("thumb"), L.thumbBytes, "photo");
    if (rawPhoto) {
      const big = cleanJpeg(rawPhoto);
      const small = rawThumb ? cleanJpeg(rawThumb) : null;
      if (!big || !small) throw new TravelError("photo");
      if (Math.max(big.width, big.height) > L.photoSide || Math.max(small.width, small.height) > L.thumbSide) throw new TravelError("photo");
      photo = big.bytes;
      thumb = small.bytes;
    }
    if (kind === "forest") {
      // 17차(지시 6): 새 숲의 발견은 분류와 장소 없이 저장한다. 보내 와도 담지 않는다(예전 글의 값은 그대로 남는다).
      row.category = null;
      row.area = null;
      const rawAudio = await bytesOf(form.get("audio"), L.audioBytes, "audio");
      if (rawAudio) {
        const wav = readWav(rawAudio);
        // 30초에서 반올림 여유만 둔다.
        if (!wav || wav.seconds > L.audioSeconds + 0.3) throw new TravelError("audio");
        audio = rawAudio;
        audioSeconds = Math.min(L.audioSeconds, Math.max(0.1, Math.round(wav.seconds * 100) / 100));
      }
      // 15차 9-1: 사진 한 장이 꼭 있어야 한다(등록 화면과 같은 규칙). 소리만으로는 받지 않는다.
      // 사진에 딸려 온 소리는 예전 자료와의 호환을 위해 그대로 받는다. 데이터베이스와 검수 흐름은 바꾸지 않았다.
      if (!photo) throw new TravelError("invalid");
    } else if (!photo) {
      throw new TravelError("photo");
    }
  } else if (kind === "feedback") {
    // 17차(지시 8-4): 후암동불주먹에게 건넨 의견. 갈래는 본문 앞의 [갈래] 로, 건넨 장소는 area 에 담는다. 작성 시각은 created_at.
    const topic = form.get("topic");
    const place = form.get("place");
    const text = clean(form.get("body"), L.feedback);
    if (!FEEDBACK_TOPICS.some((t) => t === topic) || !text) throw new TravelError("invalid");
    row.body = `[${topic}] ${text}`;
    row.area = FEEDBACK_PLACES.some((p) => p === place) ? place : null;
  } else if (kind === "bookmark") {
    row.book_title = clean(form.get("bookTitle"), L.bookTitle);
    row.book_author = clean(form.get("bookAuthor"), L.bookAuthor);
    row.quote = clean(form.get("quote"), L.quote);
    row.body = clean(form.get("body"), L.thought);
    if (!row.book_title || !row.book_author || !row.quote) throw new TravelError("invalid");
  } else {
    const color = form.get("lockColor");
    if (!LOCK_COLORS.some((c) => c === color)) throw new TravelError("invalid");
    row.lock_color = color;
    row.body = clean(form.get("body"), L.lock);
    if (!row.body) throw new TravelError("invalid");
  }

  const db = adminClient();

  // 올리는 횟수 제한과 같은 내용 거르기.
  const since = new Date(Date.now() - 86400_000).toISOString();
  const recent = await db.from("travel_posts").select("kind,status,body,quote,created_at").eq("author_id", author).neq("status", "deleting").order("created_at", { ascending: false }).limit(40);
  if (recent.error) throw new TravelError("server", 500);
  const mineRecent = recent.data ?? [];
  if (mineRecent.filter((r) => r.created_at > since).length >= L.perDay) throw new TravelError("too_many", 429);
  if (kind === "feedback") {
    // 17차 검토: 의견은 확인 전에는 지워지지 않으므로, 확인을 기다리는 의견을 한 사람이 너무 많이 쌓지 못하게 한다.
    const unread = await db.from("travel_posts").select("id", { count: "exact", head: true }).eq("author_id", author).eq("kind", "feedback").eq("status", "pending");
    if (unread.error) throw new TravelError("server", 500);
    if ((unread.count ?? 0) >= FEEDBACK_UNREAD_MAX) throw new TravelError("too_many_feedback", 429);
  } else if (mineRecent.filter((r) => r.status === "pending" && r.kind !== "feedback").length >= L.pending) {
    // 확인을 기다리는 의견은 다른 공동 콘텐츠의 검수 대기 수에 세지 않는다(의견 때문에 사진을 건네지 못하는 일이 없게).
    throw new TravelError("too_many_pending", 429);
  }
  const sameText = (r: { kind: string; body: string; quote: string | null }) => r.kind === kind && r.body === (row.body ?? "") && (r.quote ?? "") === ((row.quote as string | undefined) ?? "");
  if ((kind === "bookmark" || kind === "lock" || kind === "feedback") && mineRecent.some(sameText)) throw new TravelError("duplicate", 409);

  const created = await db.from("travel_posts").insert(row).select("*").single();
  if (created.error || !created.data) throw new TravelError("server", 500);
  const id = (created.data as Row).id;

  try {
    const store = db.storage.from(BUCKET);
    const patch: Record<string, unknown> = { status: "pending" };
    if (photo && thumb) {
      const a = await store.upload(`${id}/photo.jpg`, photo, { contentType: "image/jpeg", upsert: true });
      const b = await store.upload(`${id}/thumb.jpg`, thumb, { contentType: "image/jpeg", upsert: true });
      if (a.error || b.error) throw new TravelError("server", 500);
      patch.photo_path = `${id}/photo.jpg`;
      patch.thumbnail_path = `${id}/thumb.jpg`;
    }
    if (audio) {
      const c = await store.upload(`${id}/audio.wav`, audio, { contentType: "audio/wav", upsert: true });
      if (c.error) throw new TravelError("server", 500);
      patch.audio_path = `${id}/audio.wav`;
      patch.audio_seconds = audioSeconds;
    }
    const saved = await db.from("travel_posts").update(patch).eq("id", id).select("*").single();
    if (saved.error || !saved.data) throw new TravelError("server", 500);
    return (await toPosts([saved.data as Row], author))[0];
  } catch (error) {
    // 반쯤 올라간 것은 남기지 않는다. 지우는 데 실패하면 정리 작업이 다시 시도한다.
    await purge(id);
    throw error instanceof TravelError ? error : new TravelError("server", 500);
  }
}

/**
 * 게시물 하나를 파일과 함께 지운다. 파일을 먼저 지우고, 다 지워진 것을 확인한 뒤에 표의 줄을 지운다.
 * 중간에 실패하면 줄을 "지우는 중"으로 남겨 두어 다음 정리 때 다시 시도한다(파일만 남는 일이 없게).
 */
export async function purge(id: string): Promise<boolean> {
  const db = adminClient();
  const now = new Date().toISOString();
  const found = await db.from("travel_posts").select("id,delete_requested_at,cleanup_attempts").eq("id", id).maybeSingle();
  if (found.error) return false;
  if (!found.data) return true;
  const marked = await db
    .from("travel_posts")
    .update({ status: "deleting", delete_requested_at: found.data.delete_requested_at ?? now })
    .eq("id", id);
  if (marked.error) return false;

  const noteFailure = async () => {
    await db.from("travel_posts").update({ cleanup_attempts: (found.data?.cleanup_attempts ?? 0) + 1, last_cleanup_at: new Date().toISOString() }).eq("id", id);
    return false;
  };
  try {
    const store = db.storage.from(BUCKET);
    const listed = await store.list(id, { limit: 100 });
    if (listed.error) return noteFailure();
    const names = (listed.data ?? []).map((f) => `${id}/${f.name}`);
    if (names.length > 0) {
      const removed = await store.remove(names);
      if (removed.error) return noteFailure();
      const again = await store.list(id, { limit: 100 });
      if (again.error || (again.data ?? []).length > 0) return noteFailure();
    }
    const gone = await db.from("travel_posts").delete().eq("id", id);
    if (gone.error) return noteFailure();
    return true;
  } catch {
    return noteFailure();
  }
}

/** 글쓴이 본인(또는 관리자)만 지울 수 있다. */
export async function deletePost(id: string, user: string, admin: boolean): Promise<void> {
  const found = await adminClient().from("travel_posts").select("author_id").eq("id", id).maybeSingle();
  if (found.error) throw new TravelError("server", 500);
  if (!found.data) throw new TravelError("not_found", 404);
  if (!admin && found.data.author_id !== user) throw new TravelError("forbidden", 403);
  if (!(await purge(id))) throw new TravelError("server", 500);
}

export async function reportPost(id: string, reporter: string, form: { reason?: unknown }): Promise<void> {
  const reason = typeof form.reason === "string" ? form.reason.trim().slice(0, 300) : "";
  if (!reason) throw new TravelError("invalid");
  const db = adminClient();
  const post = await db.from("travel_posts").select("id").eq("id", id).eq("status", "approved").maybeSingle();
  if (post.error) throw new TravelError("server", 500);
  if (!post.data) throw new TravelError("not_found", 404);
  const since = new Date(Date.now() - 86400_000).toISOString();
  const count = await db.from("travel_reports").select("id", { count: "exact", head: true }).eq("reporter_id", reporter).gt("created_at", since);
  if ((count.count ?? 0) >= 10) throw new TravelError("too_many", 429);
  const saved = await db.from("travel_reports").insert({ post_id: id, reporter_id: reporter, reason });
  // 같은 사람이 같은 것을 두 번 신고하면 이미 받은 것으로 본다.
  if (saved.error && saved.error.code !== "23505") throw new TravelError("server", 500);
}

/** 관리자 화면에 필요한 것. 검수를 기다리는 것, 신고된 것, 공개 중인 것, 공개를 멈춘 것, 정리 상태, 저장 용량. */
export async function adminOverview() {
  const db = adminClient();
  const now = new Date().toISOString();
  // 17차 검토: 의견은 공개 검수 목록(확인 기다림·공개 중·공개 멈춤)에 섞지 않고 따로 읽는다.
  const pick = (status: string, limit: number, ascending: boolean) =>
    db.from("travel_posts").select("*").eq("status", status).neq("kind", "feedback").order("created_at", { ascending }).limit(limit);
  const weekAgo = new Date(Date.now() - KEEP_MS).toISOString();
  const [pending, approved, hidden, reports, deleting, expired, expiredNoStamp, failed, unread, confirmed, unreadCount] = await Promise.all([
    pick("pending", 100, true),
    pick("approved", 100, false),
    pick("hidden", 100, false),
    db.from("travel_reports").select("id,post_id,reason,created_at").is("resolved_at", null).order("created_at", { ascending: true }).limit(200),
    db.from("travel_posts").select("id", { count: "exact", head: true }).eq("status", "deleting"),
    db.from("travel_posts").select("id", { count: "exact", head: true }).lt("expires_at", now),
    // 책갈피와 자물쇠: 만료 시각이 비어 있으므로 건넨 때로 센다. 확인 전 의견도 만료 시각이 비어 있지만 지우지 않으므로 뺀다.
    db.from("travel_posts").select("id", { count: "exact", head: true }).is("expires_at", null).neq("kind", "feedback").neq("status", "draft").lt("created_at", weekAgo),
    db.from("travel_posts").select("id,cleanup_attempts,last_cleanup_at").gt("cleanup_attempts", 0).order("last_cleanup_at", { ascending: false }).limit(20),
    // 의견: 확인 전(오래된 것부터 모두), 확인함(최근에 확인한 것부터).
    db.from("travel_posts").select("*").eq("kind", "feedback").eq("status", "pending").order("created_at", { ascending: true }).limit(500),
    db.from("travel_posts").select("*").eq("kind", "feedback").eq("status", "hidden").order("reviewed_at", { ascending: false }).limit(100),
    // 확인 전 의견의 전체 수. 목록(오래된 것부터 500개)보다 많으면 관리자 화면이 알려 준다(오래된 것이 빠지지 않게 오래된 것부터 보낸다).
    db.from("travel_posts").select("id", { count: "exact", head: true }).eq("kind", "feedback").eq("status", "pending"),
  ]);
  // 17차 검토: 확인 전 의견의 전체 수를 읽지 못해도 오류로 본다(틀린 수로 "500개 넘음"을 알리지 않게).
  if (pending.error || approved.error || hidden.error || reports.error || unread.error || confirmed.error || unreadCount.error) throw new TravelError("server", 500);

  const rows = [...(pending.data as Row[]), ...(approved.data as Row[]), ...(hidden.data as Row[]), ...(unread.data as Row[]), ...(confirmed.data as Row[])];
  const posts = await toPosts(rows, null);
  const byId = new Map(posts.map((p) => [p.id, p]));
  const status = new Map(rows.map((r) => [r.id, r.status]));
  const reasons = new Map<string, string[]>();
  for (const r of reports.data ?? []) reasons.set(r.post_id, [...(reasons.get(r.post_id) ?? []), r.reason]);
  const list = (source: Row[]) => source.map((r) => ({ ...byId.get(r.id)!, status: status.get(r.id), reports: reasons.get(r.id) ?? [] }));

  // 저장 용량: 파일이 있는 게시물의 폴더를 하나씩 세어 본다(이 규모에서는 충분히 빠르다).
  const withFiles = rows.filter((r) => r.photo_path || r.audio_path);
  let files = 0;
  let bytes = 0;
  const store = db.storage.from(BUCKET);
  await Promise.all(
    withFiles.map(async (r) => {
      const listed = await store.list(r.id, { limit: 100 });
      for (const f of listed.data ?? []) {
        files += 1;
        bytes += Number((f.metadata as { size?: number } | null)?.size ?? 0);
      }
    }),
  );

  return {
    pending: list(pending.data as Row[]),
    approved: list(approved.data as Row[]),
    hidden: list(hidden.data as Row[]),
    feedback: { unread: list(unread.data as Row[]), confirmed: list(confirmed.data as Row[]), unreadTotal: typeof unreadCount.count === "number" ? unreadCount.count : null },
    cleanup: {
      /** 보관 기간(7일)이 지났지만 아직 지워지지 않은 수(공개 화면에서는 이미 빠져 있다). */
      expiredWaiting: (expired.count ?? 0) + (expiredNoStamp.count ?? 0),
      /** 지우다가 멈춘 수. 다음 정리 때 다시 시도한다. */
      deleting: deleting.count ?? 0,
      failures: (failed.data ?? []).length,
      lastFailureAt: failed.data?.[0]?.last_cleanup_at ?? null,
    },
    storage: { files, bytes, counted: withFiles.length },
  };
}

export async function adminAct(id: string, action: string): Promise<void> {
  const db = adminClient();
  const now = new Date().toISOString();
  if (action === "delete") {
    if (!(await purge(id))) throw new TravelError("server", 500);
    return;
  }
  if (action === "confirm") {
    // 17차 검토: 의견의 확인 완료. 상태를 hidden(공개하지 않음)으로 둔다. 데이터베이스가 확인 시각을 now() 로 적고,
    // 그때부터 7일 뒤를 만료 시각으로 매긴다. 이미 확인한 것은 그대로 둔다(확인 시각은 데이터베이스가 지켜 바뀌지 않는다).
    const found = await db.from("travel_posts").select("status,kind,expires_at").eq("id", id).maybeSingle();
    if (found.error) throw new TravelError("server", 500);
    if (!found.data || found.data.kind !== "feedback") throw new TravelError("not_found", 404);
    if (found.data.status === "hidden") return;
    if (found.data.status !== "pending") throw new TravelError("not_found", 404);
    // 확인 전 보관 기간(보낸 때부터 90일)이 지난 의견은 확인하지 않는다(데이터베이스도 막는다). 다음 만료 정리가 지운다.
    if (found.data.expires_at && Date.parse(found.data.expires_at) <= Date.now()) throw new TravelError("expired", 410);
    // 확인 시각은 보내지 않는다. 데이터베이스가 now() 로 한 번만 적는다(17차 검토).
    const saved = await db.from("travel_posts").update({ status: "hidden" }).eq("id", id).eq("kind", "feedback").eq("status", "pending");
    if (saved.error) throw new TravelError("server", 500);
    return;
  }
  if (action === "approve" || action === "hide") {
    const found = await db.from("travel_posts").select("status,kind").eq("id", id).maybeSingle();
    if (found.error) throw new TravelError("server", 500);
    if (!found.data || found.data.status === "draft" || found.data.status === "deleting") throw new TravelError("not_found", 404);
    // 17차: 의견은 공개하지 않는다. 승인할 수 없고(데이터베이스도 막는다), 공개 멈춤 대신 "확인 완료(confirm)"를 쓴다.
    if (found.data.kind === "feedback") throw new TravelError("invalid");
    const saved = await db.from("travel_posts").update({ status: action === "approve" ? "approved" : "hidden", reviewed_at: now }).eq("id", id);
    if (saved.error) throw new TravelError("server", 500);
  } else if (action !== "dismiss") {
    throw new TravelError("invalid");
  }
  // 승인, 공개 중단, 문제없음 모두 그 게시물에 쌓인 신고를 처리한 것으로 닫는다.
  await db.from("travel_reports").update({ resolved_at: now }).eq("post_id", id).is("resolved_at", null);
}

/**
 * 만료 정리: 보관 기간(7일)이 지난 것, 지우다 멈춘 것, 올리다 만 것을 파일과 함께 지운다.
 * 보관 기간은 숲의 발견과 사진 우체통은 데이터베이스가 매긴 만료 시각으로, 책갈피와 자물쇠는 건넨 때부터 7일로 센다.
 * 17차 검토: 의견은 데이터베이스가 매긴 만료 시각(확인 전: 보낸 지 90일, 확인 뒤: 확인한 지 7일)으로만 지운다.
 * 규칙은 src/server/retention.ts 의 cleanupFilter 한 곳에 있고, supabase/migrations/20261130120000_… 의 설명 (라)와 같다.
 * asOf 와 only 는 검증용이다(시험 게시물 하나만 만료 직전·직후의 시각으로 정리해 보기).
 */
export async function cleanup(options: { asOf?: Date; only?: string } = {}) {
  const db = adminClient();
  const asOf = (options.asOf ?? new Date()).toISOString();
  const stale = new Date(Date.now() - STALE_DRAFT_MS).toISOString();
  const weekBefore = new Date(Date.parse(asOf) - KEEP_MS).toISOString();
  let query = db
    .from("travel_posts")
    .select("id")
    .or(cleanupFilter(asOf, weekBefore, stale))
    .order("created_at", { ascending: true })
    .limit(100);
  if (options.only) query = query.eq("id", options.only);
  const found = await query;
  if (found.error) throw new TravelError("server", 500);
  let removed = 0;
  let failed = 0;
  for (const row of found.data ?? []) {
    if (await purge(row.id)) removed++;
    else failed++;
  }
  return { found: (found.data ?? []).length, removed, failed };
}
