"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { SoundPlayer } from "@/features/shared/Sound";
import { apiPath, getAdminAuth } from "@/lib/supabase";
import { BRAND } from "@/lib/brand";
import { categoryName, FEEDBACK_KEEP_AFTER_CONFIRM_DAYS, FEEDBACK_KEEP_UNCONFIRMED_DAYS, KIND_NAMES, TRAVEL_LIMITS, type TravelPost } from "@/lib/travel";

/**
 * 관리자 화면: 여행자들이 건넨 것을 확인해 공개하거나, 공개를 멈추거나, 지운다.
 * 이 화면은 버튼만 보여 줄 뿐이고, 누가 관리자인지와 실제 처리는 모두 서버가 판단한다.
 */

interface AdminPost extends Omit<TravelPost, "status"> {
  status?: string;
  reports: string[];
}

interface Overview {
  pending: AdminPost[];
  approved: AdminPost[];
  hidden: AdminPost[];
  /** 17차 검토: 날다람쥐(18차부터 남산골 밤주먹)에게 건넨 의견. 공개 검수 목록과 따로, 확인 전·확인함으로 나뉜다. */
  /** unreadTotal: 확인 전 의견의 전체 수. 서버가 세지 못했으면 null(이때는 "더 있음"을 알리지 않는다). */
  feedback?: { unread: AdminPost[]; confirmed: AdminPost[]; unreadTotal: number | null };
  cleanup: { expiredWaiting: number; deleting: number; failures: number; lastFailureAt: string | null };
  storage: { files: number; bytes: number; counted: number };
  /**
   * 18차 후속: 새 엽서(나의 여행 사진첩의 사진을 우체통에 넣은 것). 사전 승인 없이 공개되므로 신고를 보고 사후에 내린다.
   * 서버에 사진첩 표가 아직 없으면 null.
   */
  album?: { reported: AdminPost[]; showing: AdminPost[]; hidden: AdminPost[]; photos: number } | null;
}

type Tab = "pending" | "feedback" | "reported" | "approved" | "hidden" | "album" | "state";
type Gate = "checking" | "signed-out" | "not-admin" | "ready" | "offline";

const TABS: { id: Tab; label: string }[] = [
  { id: "pending", label: "확인 기다림" },
  // 17차: 날다람쥐(18차부터 남산골 밤주먹)에게 건넨 의견. 공개하지 않고 운영자만 읽는다.
  { id: "feedback", label: "여행자 의견" },
  { id: "reported", label: "신고된 것" },
  { id: "approved", label: "공개 중" },
  { id: "hidden", label: "공개 멈춤" },
  // 18차 후속: 우체통에 넣은 새 엽서. 신고된 것이 먼저 보인다.
  { id: "album", label: "새 엽서" },
  { id: "state", label: "저장과 정리" },
];

/**
 * 지워지는 시각까지 남은 시간(밀리초). 17차 검토: 날짜만 잘라 서울 날짜와 견주지 않고, 만료 시각 전체로 잰다.
 * 시각이 없으면 아주 큰 수(지워질 때가 정해지지 않음).
 */
function msLeft(iso: string | null | undefined): number {
  if (!iso) return Number.POSITIVE_INFINITY;
  return Date.parse(iso) - Date.now();
}
const DAY_MS = 86_400_000;

/** 서울 시각으로 "2026. 11. 30. 오후 6:08:00" 꼴. 관리자 화면의 시각은 모두 서울 시각이다. */
function seoulTime(iso: string): string {
  return new Date(iso).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" });
}

/** 서울 날짜로 "2026. 11. 30." 꼴. */
function seoulDate(iso: string): string {
  return new Date(iso).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" });
}

function megabytes(bytes: number): string {
  return `${(bytes / 1_000_000).toFixed(bytes < 10_000_000 ? 2 : 1)}MB`;
}

async function request<T>(path: string, token: string, init: RequestInit = {}): Promise<{ status: number; body: T | null }> {
  try {
    const response = await fetch(apiPath(path), { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}` }, cache: "no-store" });
    return { status: response.status, body: (await response.json().catch(() => null)) as T | null };
  } catch {
    return { status: 0, body: null };
  }
}

function Item({ post, busy, onAct }: { post: AdminPost; busy: boolean; onAct: (id: string, action: string) => void }) {
  const [asking, setAsking] = useState(false);
  return (
    <li className="admin-item">
      <div className="admin-media">
        {post.thumbUrl && post.photoUrl && (
          <a href={post.photoUrl} target="_blank" rel="noreferrer" aria-label="사진을 새 창에서 크게 보기">
            {/* 서버가 잠깐만 내어 주는 주소라 일반 img 를 쓴다. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={post.thumbUrl} alt={post.body || "건넨 사진"} />
          </a>
        )}
        {post.audioUrl && <SoundPlayer src={post.audioUrl} seconds={post.audioSeconds} label="녹음" />}
      </div>
      <div className="admin-text">
        <p className="admin-kind">
          {KIND_NAMES[post.kind]}
          {/* 17차부터 새 숲의 발견에는 분류·장소가 없다. 예전 글에만 있다. */}
          {post.kind === "forest" && post.category ? `, ${categoryName(post.category)}` : ""}
          {post.kind === "forest" && post.area ? `, ${post.area}` : ""}
          {post.kind === "feedback" ? `, ${post.area ?? "장소 모름"}에서` : ""}
        </p>
        {post.quote && (
          <p>
            “{post.quote}” ({post.bookAuthor}, 《{post.bookTitle}》)
          </p>
        )}
        {post.body && <p className="admin-body">{post.body}</p>}
        <p className="note">
          {post.nickname}, 건넨 날 {post.createdAt ? (post.kind === "feedback" ? seoulTime(post.createdAt) : seoulDate(post.createdAt)) : post.createdOn}
          {post.visitedOn ? `, 다녀온 날 ${post.visitedOn}` : ""}
          {/* 의견: 확인 전에는 지워지지 않는다. 확인하면 확인한 때와, 그때부터 7일 뒤 지워지는 날을 보여 준다. */}
          {post.kind === "feedback"
            ? post.reviewedAt
              ? `, ${seoulTime(post.reviewedAt)}에 확인함 · ${post.expiresAt ? seoulTime(post.expiresAt) : ""}에 지워짐`
              : `, 확인 전 · 확인하지 않으면 ${post.expiresAt ? seoulTime(post.expiresAt) : ""}에 지워짐(보낸 때부터 ${FEEDBACK_KEEP_UNCONFIRMED_DAYS}일)`
            : post.expiresAt
              ? `, ${seoulDate(post.expiresAt)}에 사라짐`
              : ""}
        </p>
        {post.reports.length > 0 && (
          <ul className="admin-reports" aria-label="신고된 까닭">
            {post.reports.map((reason, index) => (
              <li key={`${reason}-${index}`}>{reason}</li>
            ))}
          </ul>
        )}
        {post.kind === "feedback" && !post.reviewedAt && msLeft(post.expiresAt) <= 14 * DAY_MS && (
          <p className="admin-warn">
            {msLeft(post.expiresAt) <= 0 ? "보관 기간이 지나 다음 정리 때 지워집니다." : `${Math.ceil(msLeft(post.expiresAt) / DAY_MS)}일 안에 지워집니다. 먼저 확인해 주세요.`}
          </p>
        )}
        <div className="row">
          {post.status !== "approved" && post.kind !== "feedback" && (
            <button type="button" className="button-primary is-small" disabled={busy} onClick={() => onAct(post.id, "approve")}>
              공개 승인
            </button>
          )}
          {post.status === "approved" && post.reports.length > 0 && (
            <button type="button" className="button-quiet is-small" disabled={busy} onClick={() => onAct(post.id, "dismiss")}>
              문제없음(신고 닫기)
            </button>
          )}
          {/* 17차 검토: 의견은 승인·공개 멈춤이 없고 "확인 완료"만 있다(서버와 데이터베이스도 승인을 막는다). */}
          {post.kind === "feedback"
            ? !post.reviewedAt &&
              msLeft(post.expiresAt) > 0 && (
                <button type="button" className="button-primary is-small" disabled={busy} onClick={() => onAct(post.id, "confirm")}>
                  확인 완료
                </button>
              )
            : post.status !== "hidden" && (
                <button type="button" className="button-quiet is-small" disabled={busy} onClick={() => onAct(post.id, "hide")}>
                  {post.status === "approved" ? "공개 멈추기" : "공개하지 않기"}
                </button>
              )}
          {asking ? (
            <>
              <span className="note">파일까지 지워지고 되돌릴 수 없어요.</span>
              <button type="button" className="button-quiet is-small" disabled={busy} onClick={() => onAct(post.id, "delete")}>
                지울게요
              </button>
              <button type="button" className="link-button" onClick={() => setAsking(false)}>
                그만두기
              </button>
            </>
          ) : (
            <button type="button" className="link-button" disabled={busy} onClick={() => setAsking(true)}>
              삭제
            </button>
          )}
        </div>
      </div>
    </li>
  );
}

/** 18차 후속: 새 엽서 한 장. 공개 내리기(다시 공개되지 않음), 신고만 닫기, 사진까지 삭제. */
function AlbumItem({ post, hidden, busy, onAct }: { post: AdminPost; hidden: boolean; busy: boolean; onAct: (id: string, action: string) => void }) {
  const [asking, setAsking] = useState(false);
  return (
    <li className="admin-item">
      <div className="admin-media">
        {post.thumbUrl && post.photoUrl && (
          <a href={post.photoUrl} target="_blank" rel="noreferrer" aria-label="사진을 새 창에서 크게 보기">
            {/* 서버가 잠깐만 내어 주는 주소라 일반 img 를 쓴다. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={post.thumbUrl} alt={post.body || "새 엽서의 사진"} />
          </a>
        )}
      </div>
      <div className="admin-text">
        <p className="admin-kind">새 엽서, {post.place ?? ""}</p>
        {post.body && <p className="admin-body">{post.body}</p>}
        <p className="note">
          {post.nickname}, 넣은 날 {post.createdAt ? seoulDate(post.createdAt) : post.createdOn}
          {post.expiresAt && !hidden ? `, ${seoulDate(post.expiresAt)}에 전시에서 빠짐(사진첩의 사진은 남음)` : ""}
          {hidden ? ", 공개를 내림" : ""}
        </p>
        {post.reports.length > 0 && (
          <ul className="admin-reports" aria-label="신고된 까닭">
            {post.reports.map((reason, index) => (
              <li key={`${reason}-${index}`}>{reason}</li>
            ))}
          </ul>
        )}
        <div className="row">
          {!hidden && (
            <button type="button" className="button-quiet is-small" disabled={busy} onClick={() => onAct(post.id, "hide")}>
              공개 내리기
            </button>
          )}
          {post.reports.length > 0 && (
            <button type="button" className="button-quiet is-small" disabled={busy} onClick={() => onAct(post.id, "dismiss")}>
              문제없음(신고 닫기)
            </button>
          )}
          {asking ? (
            <>
              <span className="note">여행자의 사진첩에서도 사진이 지워지고 되돌릴 수 없어요.</span>
              <button type="button" className="button-quiet is-small" disabled={busy} onClick={() => onAct(post.id, "delete")}>
                지울게요
              </button>
              <button type="button" className="link-button" onClick={() => setAsking(false)}>
                그만두기
              </button>
            </>
          ) : (
            <button type="button" className="link-button" disabled={busy} onClick={() => setAsking(true)}>
              사진까지 삭제
            </button>
          )}
        </div>
      </div>
    </li>
  );
}

export function AdminScreen() {
  const [gate, setGate] = useState<Gate>("checking");
  const [token, setToken] = useState("");
  const [data, setData] = useState<Overview | null>(null);
  const [tab, setTab] = useState<Tab>("pending");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const load = useCallback(async (bearer: string) => {
    const result = await request<Overview & { error?: string }>("/api/travel/admin", bearer);
    if (result.status === 200 && result.body) {
      setData(result.body);
      setGate("ready");
    } else if (result.status === 403) setGate("not-admin");
    else if (result.status === 401) setGate("signed-out");
    else setGate("offline");
  }, []);

  useEffect(() => {
    const auth = getAdminAuth();
    let alive = true;
    void (async () => {
      const session = auth ? (await auth.auth.getSession()).data.session : null;
      if (!alive) return;
      if (!auth) setGate("offline");
      else if (!session) setGate("signed-out");
      else {
        setToken(session.access_token);
        await load(session.access_token);
      }
    })();
    return () => {
      alive = false;
    };
  }, [load]);

  const signIn = async (e: FormEvent) => {
    e.preventDefault();
    const auth = getAdminAuth();
    if (!auth || busy) return;
    setBusy(true);
    setMessage("");
    const result = await auth.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    setPassword("");
    if (result.error || !result.data.session) {
      setMessage("로그인하지 못했어요. 아이디와 비밀번호를 다시 확인해 주세요.");
      return;
    }
    setToken(result.data.session.access_token);
    setGate("checking");
    await load(result.data.session.access_token);
  };

  const signOut = async () => {
    await getAdminAuth()?.auth.signOut();
    setToken("");
    setData(null);
    setGate("signed-out");
  };

  const act = async (id: string, action: string) => {
    setBusy(true);
    setMessage("");
    const result = await request(`/api/travel/admin/posts/${id}`, token, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) });
    if (result.status !== 200) setMessage("처리하지 못했어요. 잠시 뒤에 다시 눌러 주세요.");
    await load(token);
    setBusy(false);
  };

  const actAlbum = async (id: string, action: string) => {
    setBusy(true);
    setMessage("");
    const result = await request(`/api/travel/admin/album/${id}`, token, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) });
    if (result.status !== 200) setMessage("처리하지 못했어요. 잠시 뒤에 다시 눌러 주세요.");
    await load(token);
    setBusy(false);
  };

  const runCleanup = async () => {
    setBusy(true);
    const result = await request<{ found: number; removed: number; failed: number }>("/api/travel/admin/cleanup", token, { method: "POST" });
    setMessage(result.status === 200 && result.body ? `정리할 것 ${result.body.found}건 가운데 ${result.body.removed}건을 지웠고, ${result.body.failed}건은 실패했어요.` : "정리를 돌리지 못했어요.");
    await load(token);
    setBusy(false);
  };

  const reported = data ? data.approved.filter((p) => p.reports.length > 0) : [];
  // 17차: 의견은 공개 검수 목록과 따로 본다(읽기 전은 확인 기다림, 읽은 것은 공개 멈춤 상태로 저장된다).
  // 17차 검토: 서버가 의견을 공개 검수 목록에서 빼고 따로 보낸다(확인 전이 먼저, 그다음 확인함).
  const feedback = [...(data?.feedback?.unread ?? []), ...(data?.feedback?.confirmed ?? [])];
  const albumCards = [...(data?.album?.reported ?? []), ...(data?.album?.showing ?? [])];
  const lists: Record<Exclude<Tab, "state">, AdminPost[]> = {
    pending: data?.pending ?? [],
    feedback,
    reported,
    approved: data?.approved ?? [],
    hidden: data?.hidden ?? [],
    album: [...albumCards, ...(data?.album?.hidden ?? [])],
  };

  return (
    <main className="page admin">
      <div className="page-inner">
        <p className="page-brand">산넘어산 관리</p>
        <h1>여행자들이 건넨 것</h1>
        {/* 18차 정정: 운영자의 표시용 닉네임. 로그인 계정·권한과는 상관없이 화면에만 보인다. */}
        <p className="note">운영자 {BRAND.operator}</p>

        {gate === "checking" && <p className="note">확인하는 중</p>}
        {gate === "offline" && <p className="notice">서버에 연결하지 못했어요. 잠시 뒤에 화면을 새로 고쳐 주세요.</p>}

        {gate === "signed-out" && (
          <form className="shared-form" onSubmit={signIn}>
            <p>관리자 계정으로 로그인해 주세요. 여행자는 이 화면을 쓸 수 없습니다.</p>
            <label className="field">
              <span>아이디(이메일 형식)</span>
              <input type="email" value={email} autoComplete="username" onChange={(e) => setEmail(e.target.value)} required />
            </label>
            <label className="field">
              <span>비밀번호</span>
              <input type="password" value={password} autoComplete="current-password" onChange={(e) => setPassword(e.target.value)} required />
            </label>
            {message && (
              <p className="shared-error" role="alert">
                {message}
              </p>
            )}
            <button type="submit" className="button-primary" disabled={busy}>
              {busy ? "확인하는 중" : "로그인"}
            </button>
          </form>
        )}

        {gate === "not-admin" && (
          <>
            <p className="notice">이 계정에는 관리자 권한이 없습니다.</p>
            <button type="button" className="button-quiet is-small" onClick={signOut}>
              로그아웃
            </button>
          </>
        )}

        {gate === "ready" && data && (
          <>
            <div className="choice-row admin-tabs" role="group" aria-label="보기">
              {TABS.map((t) => (
                <button key={t.id} type="button" className="choice" aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>
                  {t.label}
                  {t.id === "feedback"
                    ? ` ${typeof data?.feedback?.unreadTotal === "number" ? data.feedback.unreadTotal : (data?.feedback?.unread.length ?? 0)}`
                    : t.id === "album"
                      ? ` ${data?.album?.reported.length ?? 0}`
                      : t.id !== "state"
                        ? ` ${lists[t.id].length}`
                        : ""}
                </button>
              ))}
              <button type="button" className="link-button" onClick={() => load(token)}>
                새로 고침
              </button>
              <button type="button" className="link-button" onClick={signOut}>
                로그아웃
              </button>
            </div>
            {message && (
              <p className="notice" role="status">
                {message}
              </p>
            )}

            {tab === "feedback" && (
              <p className="note">
                여행자에게는 공개되지 않습니다. 확인 전 의견은 오래된 것부터 보이고, 보낸 날부터 {FEEDBACK_KEEP_UNCONFIRMED_DAYS}일까지 남습니다. 확인 완료를 누르면 그때부터 {FEEDBACK_KEEP_AFTER_CONFIRM_DAYS}일 뒤 만료 정리가 지웁니다.
                {typeof data?.feedback?.unreadTotal === "number" &&
                  data.feedback.unreadTotal > data.feedback.unread.length &&
                  ` 확인 전 의견이 모두 ${data.feedback.unreadTotal}개라, 오래된 ${data.feedback.unread.length}개만 보입니다. 확인하면 다음 것이 이어서 보입니다.`}
              </p>
            )}
            {tab === "album" && (
              <p className="note">
                {data.album
                  ? `우체통에 넣은 새 엽서는 사전 승인 없이 바로 공개되고, 넣은 때부터 7일 동안 보입니다. 신고된 엽서가 먼저 보입니다(옆의 수는 신고된 엽서). 공개를 내리면 다시 공개되지 않고, 사진은 여행자의 사진첩에 남습니다. 지금 사진첩에 있는 사진은 모두 ${data.album.photos}장입니다.`
                  : "서버에 나의 여행 사진첩 표가 아직 없습니다(새 SQL 실행 전). 새 엽서 기능은 SQL 실행 뒤에 열립니다."}
              </p>
            )}
            {tab === "album" ? (
              lists.album.length === 0 ? (
                <p className="note">여기에는 지금 아무것도 없습니다.</p>
              ) : (
                <ul className="admin-list">
                  {lists.album.map((post) => (
                    <AlbumItem key={post.id} post={post} hidden={!albumCards.some((c) => c.id === post.id)} busy={busy} onAct={actAlbum} />
                  ))}
                </ul>
              )
            ) : null}
            {tab !== "state" &&
              tab !== "album" &&
              (lists[tab].length === 0 ? (
                <p className="note">여기에는 지금 아무것도 없습니다.</p>
              ) : (
                <ul className="admin-list">
                  {lists[tab].map((post) => (
                    <Item key={post.id} post={post} busy={busy} onAct={act} />
                  ))}
                </ul>
              ))}

            {tab === "state" && (
              <section className="admin-state">
                <h2>저장 용량</h2>
                <p>
                  사진·소리 파일 {data.storage.files}개, 모두 {megabytes(data.storage.bytes)} (파일이 있는 게시물 {data.storage.counted}건 기준)
                </p>
                <h2>만료 정리</h2>
                <p>여행자가 건넨 것은 모두(숲의 발견, 사진 우체통, 책갈피, 자물쇠) 건넨 때부터 {TRAVEL_LIMITS.keepDays}일(168시간)이 지나면 공개 화면에서 바로 빠지고, 매일 새벽 3시 30분에 사진·소리 파일과 함께 지워집니다. 여행자가 자기 기기에 간직한 기록은 서버와 무관하게 남습니다.</p>
                <dl className="admin-facts">
                  <div>
                    <dt>{TRAVEL_LIMITS.keepDays}일이 지나 지워지기를 기다리는 것</dt>
                    <dd>{data.cleanup.expiredWaiting}건</dd>
                  </div>
                  <div>
                    <dt>지우다가 멈춘 것(다음 정리 때 다시 시도)</dt>
                    <dd>{data.cleanup.deleting}건</dd>
                  </div>
                  <div>
                    <dt>지우기에 실패한 적이 있는 것</dt>
                    <dd>
                      {data.cleanup.failures}건{data.cleanup.lastFailureAt ? ` (마지막 실패 ${data.cleanup.lastFailureAt.slice(0, 16).replace("T", " ")} UTC)` : ""}
                    </dd>
                  </div>
                </dl>
                <button type="button" className="button-quiet is-small" disabled={busy} onClick={runCleanup}>
                  지금 정리하기
                </button>
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}
