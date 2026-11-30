"use client";

import { Fragment, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { live, useGame } from "@/game/core/store";
import { Cover } from "@/features/seoullo/SeoulloFlow";
import { useJournal } from "@/lib/journal";
import {
  hasMedia,
  LOCK_COLORS,
  TRAVEL_ERRORS,
  TRAVEL_KINDS,
  TRAVEL_LIMITS as L,
  type SharedKind,
  type TravelKind,
  type TravelPost,
} from "@/lib/travel";
import { cheerSquirrel, SQUIRREL_LINES, SQUIRREL_NAME } from "@/game/core/squirrelState";
import { albumError, reportCard, unpostCard } from "@/features/album/api";
import { PostcardCompose } from "@/features/album/PostcardCompose";
import { playPostDrop, usePostbox } from "@/features/album/postbox";
import { POSTCARD_SHOW_DAYS, SEASON_NAMES } from "@/lib/album";
import { removePost, reportPost, sendPost, TravelFailure, useFeed, useTravelPosts } from "./api";
import { preparePhoto, type PreparedPhoto } from "./media";
import { SoundPlayer } from "./Sound";

/**
 * 여행자들이 함께 남기는 것을 보고 건네는 화면. 네 공간이 같은 틀을 쓰고, 보여 주는 모양만 다르다.
 * 건넨 것은 관리자가 확인한 뒤에 공개된다. 실제 남산에서 찍었다는 것은 건넨 사람의 확인에 따른다.
 * 숲의 발견은 13차부터 사진 한 장으로만 건넨다(소리와 장소는 묻지 않는다). 그 전에 건넨 소리는 지워질 때까지 그대로 들려준다.
 */

interface KindText {
  place: string;
  title: string;
  headline: string;
  /** 제목 아래의 핵심 문장(16차, 숲의 관찰소). */
  copy?: string;
  /** 소개. "\n" 에서 줄을 바꾼다. */
  lead: string;
  /** 둘러보기와 남기기 화면의 작은 제목(16차, 숲의 관찰소). */
  browseTitle?: string;
  composeTitle?: string;
  browse: string;
  compose: string;
  composeLead: string[];
  empty: string;
  send: string;
  promises: string[];
}

const KEEP_WEEK = `관리자가 확인한 뒤 공개되고, 건넨 때부터 ${L.keepDays}일 뒤에 사진과 함께 지워집니다.`;
const KEEP_COPY = `관리자가 확인한 뒤 공개되고, 건넨 때부터 ${L.keepDays}일 뒤에 서버에서 지워집니다. 내 기기에 함께 남긴 기록은 그대로 있습니다.`;

const TEXT: Record<SharedKind, KindText> = {
  // 16차: 여행자들이 함께 만드는 작은 자연 관찰일지. 문구는 기획자 확정안 그대로다("이번 주, 숲에서 만난 것들."은 내렸다).
  forest: {
    place: "남산둘레길",
    title: "숲의 발견",
    headline: "숲의 관찰소",
    copy: "오늘, 숲에서 무엇을 만났나요?",
    lead: "무심코 지나쳤던 작은 생명들.\n여행자들이 발견한 남산의 자연을 만나보세요.",
    browseTitle: "여행자들의 발견",
    composeTitle: "나의 발견 남기기",
    browse: "발견 둘러보기",
    compose: "발견 남기기",
    composeLead: ["이름을 몰라도 괜찮아요.\n당신이 발견한 자연의 모습을 보여주세요."],
    empty: "아직 숲의 이야기가 도착하지 않았어요. 당신의 발견이 첫 이야기가 될 수 있어요.",
    send: "발견 남기기",
    promises: ["직접 찍은 사진입니다.", "다른 사람의 얼굴, 개인정보, 사적인 대화가 담겨 있지 않습니다.", "둥지나 굴처럼 야생동물이 사는 정확한 자리를 드러내지 않았습니다.", KEEP_WEEK],
  },
  bookmark: {
    place: "남산도서관",
    title: "여행자의 책갈피",
    headline: "여행자의 책갈피",
    lead: "다른 여행자가 책에서 만나 여기에 꽂아 둔 한 줄입니다.",
    browse: "책갈피 둘러보기",
    compose: "책갈피 꽂기",
    composeLead: ["책 속의 한두 문장만 옮기고, 제목과 저자를 함께 적어 주세요. 긴 본문이나 페이지 전체는 받지 않습니다.", "여기에 꽂은 문장은 내 책갈피에도 함께 남습니다. 나만 보려고 저장한 문장은 여기로 넘어오지 않습니다."],
    empty: "아직 꽂혀 있는 책갈피가 없어요. 좋아하는 한 줄을 처음으로 꽂아 보세요.",
    send: "책갈피 꽂기",
    promises: ["책의 한두 문장만 옮겼고, 제목과 저자를 적었습니다.", "다른 사람의 개인정보를 적지 않았습니다.", KEEP_COPY],
  },
  lock: {
    place: "남산 전망대",
    title: "우리가 남긴 마음",
    headline: "우리가 남긴 마음",
    lead: "여행자들이 전망대 난간에 걸어 둔 마음입니다.",
    browse: "마음 둘러보기",
    compose: "자물쇠 걸기",
    composeLead: ["다른 여행자도 볼 수 있는 자물쇠입니다. 여기에 건 자물쇠는 내 사랑의 자물쇠에도 함께 남습니다. 나만 보는 자물쇠는 여기로 넘어오지 않습니다."],
    empty: "아직 걸려 있는 자물쇠가 없어요. 첫 번째 마음을 걸어 보세요.",
    send: "자물쇠 걸기",
    promises: ["다른 사람의 실명, 연락처 같은 개인정보를 적지 않았습니다.", KEEP_COPY],
  },
  postcard: {
    place: "남산케이블카, 여행자의 사진 우체통",
    title: "요즘, 남산은",
    headline: "요즘, 남산은",
    lead: "먼저 남산을 다녀온 여행자들이 건네는 풍경.",
    browse: "풍경 둘러보기",
    compose: "나의 남산 건네기",
    composeLead: ["최근 남산을 다녀오셨나요?", "당신이 만난 남산의 풍경을 다음 여행자에게 건네주세요."],
    empty: "아직 도착한 사진이 없어요. 당신이 만난 남산을 처음으로 건네 보세요.",
    send: "사진 건네기",
    // 17차(지시 11-6): 사람이 나온 사진도 건넬 수 있으므로, 아래의 확인(POSTCARD_CHECKS)을 하나씩 받는다.
    promises: ["남산에서 직접 찍은 사진입니다.", KEEP_WEEK, "사진의 위치(GPS) 같은 촬영 기록은 지우고 보냅니다."],
  },
};

/**
 * 17차(지시 11-6): 사진 우체통에 건네기 전의 확인. 모두 표시해야 건넬 수 있다. 신분증이나 얼굴 인식은 쓰지 않는다.
 * 난간 전시 동의는 공개 동의와 따로 받는다. 문장은 지시의 확인 항목을 옮긴 것이다(AI가 쓴 문장, B201).
 */
const POSTCARD_CHECKS = [
  "사진에 내가 나온다면, 다른 여행자에게 공개되어도 괜찮습니다.",
  "다른 사람이 나온다면, 그 사람에게 찍고 공개해도 된다는 동의를 받았습니다.",
  "미성년자가 나온다면, 보호자의 동의를 받았습니다.",
  "연락처, 차량번호, 집 주소처럼 개인정보가 보이지 않습니다.",
  "산 위 승강장의 ‘추억이 걸리는 난간’과 객실 액자에 전시되는 데 동의합니다.",
] as const;

const REPORT_REASONS = ["다른 사람의 얼굴이나 개인정보가 보여요", "남산과 관계없거나 불편한 내용이에요", "다른 사람의 사진이나 글을 가져온 것 같아요", "야생동물이 사는 자리가 드러나요"];

/** 새 엽서(산넘어산 안에서 찍은 사진과 짧은 메시지)의 신고 까닭. 예전 엽서의 까닭에서 이 엽서에 맞는 것만 고르고 하나를 더했다. */
const ALBUM_REPORT_REASONS = ["남산과 관계없거나 불편한 내용이에요", "다른 사람의 이름이나 연락처 같은 개인정보가 적혀 있어요"];

const STATUS_LABEL = { pending: "확인을 기다리는 중", approved: "공개 중", hidden: "공개가 멈췄어요" } as const;

/** "\n" 에서 줄을 바꿔 그린다(확정 문구의 줄바꿈을 지키기 위함). */
function Lines({ text }: { text: string }) {
  const parts = text.split("\n");
  return (
    <>
      {parts.map((part, i) => (
        <Fragment key={i}>
          {/* 띄어쓰기를 함께 두어, 글자로 읽을 때(화면 낭독기 등) 두 줄의 낱말이 붙지 않게 한다. */}
          {i > 0 && (
            <>
              {" "}
              <br />
            </>
          )}
          {part}
        </Fragment>
      ))}
    </>
  );
}

function day(iso: string | null): string {
  return iso ? iso.slice(0, 10).replaceAll("-", ".") : "";
}

function failureText(error: unknown): string {
  const code = error instanceof TravelFailure ? error.code : "server";
  return TRAVEL_ERRORS[code] ?? TRAVEL_ERRORS.server;
}

function todayLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** 내가 남긴 것은 지우고, 다른 여행자의 것은 신고한다. */
function PostTools({ post, onRemoved }: { post: TravelPost; onRemoved: (id: string) => void }) {
  const [mode, setMode] = useState<"idle" | "asking" | "busy" | "reported">("idle");
  const [message, setMessage] = useState("");

  // 18차 후속: 새 엽서(사진첩의 사진)는 지우는 대신 공개를 취소한다(사진은 사진첩에 남는다). 신고도 사진첩의 경로로 간다.
  const album = post.source === "album";
  const remove = async () => {
    setMode("busy");
    try {
      if (album) await unpostCard(post.id);
      else await removePost(post.id);
      onRemoved(post.id);
    } catch (error) {
      setMessage(album ? albumError(error) : failureText(error));
      setMode("idle");
    }
  };
  const report = async (reason: string) => {
    setMode("busy");
    try {
      if (album) await reportCard(post.id, reason);
      else await reportPost(post.id, reason);
      setMode("reported");
      setMessage("신고를 받았어요. 관리자가 확인합니다.");
    } catch (error) {
      setMessage(album ? albumError(error) : failureText(error));
      setMode("idle");
    }
  };

  return (
    <div className="shared-tools">
      {post.mine && post.status && <span className={`shared-status is-${post.status}`}>{STATUS_LABEL[post.status]}</span>}
      {mode === "idle" && (
        <button type="button" className="link-button" onClick={() => setMode("asking")}>
          {post.mine ? (album ? "공개 취소" : "지우기") : "신고하기"}
        </button>
      )}
      {mode === "asking" && post.mine && (
        <span className="shared-ask" role="group" aria-label={album ? "공개를 취소할까요?" : "지울까요?"}>
          <span>{album ? "전시에서 내려가요. 사진은 나의 여행 사진첩에 남아요." : "지우면 되돌릴 수 없어요."}</span>
          <button type="button" className="link-button" onClick={remove}>
            {album ? "공개 취소" : "지울게요"}
          </button>
          <button type="button" className="link-button" onClick={() => setMode("idle")}>
            그만두기
          </button>
        </span>
      )}
      {mode === "asking" && !post.mine && (
        <span className="shared-ask is-report" role="group" aria-label="신고하는 까닭">
          {(album ? ALBUM_REPORT_REASONS : REPORT_REASONS).map((reason) => (
            <button key={reason} type="button" className="choice" onClick={() => report(reason)}>
              {reason}
            </button>
          ))}
          <button type="button" className="link-button" onClick={() => setMode("idle")}>
            그만두기
          </button>
        </span>
      )}
      {mode === "busy" && <span className="note">처리하는 중</span>}
      {message && (
        <span className="note" role="status">
          {message}
        </span>
      )}
    </div>
  );
}

/** 사진을 엽서처럼 크게 본다. */
export function PostcardView({ post, onClose, onNext }: { post: TravelPost; onClose: () => void; onNext?: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    // 엽서를 보는 동안 여행자가 엽서를 손에 든다(함께 걷는 여행자에게도 그렇게 보인다).
    live.holding = "postcard";
    return () => {
      window.removeEventListener("keydown", onKey, true);
      live.holding = null;
      previous?.focus?.();
    };
  }, [onClose]);

  // 긴 목록을 내려 보던 중이거나 작은 탑승 화면 안에서 열어도 화면 한가운데에 뜨도록, 문서 맨 바깥에 그린다.
  return createPortal(
    <div className="scrim is-soft is-fixed" onClick={onClose}>
      <div ref={ref} className="postcard" role="dialog" aria-modal="true" aria-label={`${post.nickname}의 엽서`} tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        {/* 서버가 잠깐만 내어 주는 주소라 일반 img 를 쓴다. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="postcard-photo" src={post.photoUrl ?? post.thumbUrl ?? ""} alt={post.body || `${post.nickname} 여행자가 건넨 남산 사진`} />
        <div className="postcard-back">
          <div className="postcard-text">
            {/* 17차: 숲의 발견은 분류 없이 한 목록이다. 예전 글의 분류 값은 서버에 그대로 두되 화면에는 붙이지 않는다. */}
            {post.body && <p className="postcard-body">{post.body}</p>}
            <p className="postcard-from">{post.nickname}</p>
          </div>
          <div className="postcard-stamp" aria-hidden="true">
            <span>{day(post.kind === "forest" || post.source === "album" ? post.createdOn : post.visitedOn)}</span>
            <span>{post.source === "album" && post.season ? SEASON_NAMES[post.season] : "남산"}</span>
          </div>
        </div>
        {post.source === "album" && post.place && (
          <p className="postcard-place">
            {post.place}
            {post.season ? `, ${SEASON_NAMES[post.season]}` : ""}
          </p>
        )}
        {post.audioUrl && <SoundPlayer src={post.audioUrl} seconds={post.audioSeconds} label={`${post.nickname}의 녹음`} />}
        <div className="row postcard-actions">
          {/* 숲의 발견은 찍은 날을 묻지 않으므로 건넨 날만 적는다. */}
          <span className="note">
            {post.kind === "forest"
              ? `${day(post.createdOn)}에 건넨 발견`
              : post.source === "album"
                ? `${day(post.createdOn)}에 우체통에 넣은 엽서`
                : post.visitedOn
                  ? `${day(post.visitedOn)}에 만난 남산`
                  : ""}
          </span>
          {onNext && (
            <button type="button" className="button-quiet is-small" onClick={onNext}>
              다음 사진
            </button>
          )}
          <button type="button" className="button-quiet is-small" onClick={onClose}>
            닫기
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** 마음에 드는 문장을 내 책갈피에 담는다. 이 기기에만 저장되고, 서버의 문장이 지워져도 남는다. */
function KeepQuote({ post }: { post: TravelPost }) {
  const kept = useJournal((s) => s.bookmarks.some((b) => b.sentence === post.quote && b.title === post.bookTitle));
  const addBookmark = useJournal((s) => s.addBookmark);
  if (kept) return <p className="shared-kept">내 책갈피에 담겨 있어요.</p>;
  return (
    <button
      type="button"
      className="link-button"
      aria-label={`《${post.bookTitle}》의 문장을 내 책갈피에 담기`}
      onClick={() => addBookmark({ title: post.bookTitle ?? "", author: post.bookAuthor ?? "", sentence: post.quote ?? "", memo: "", from: post.nickname })}
    >
      내 책갈피에 담기
    </button>
  );
}

function PostCard({ post, onOpen, onRemoved }: { post: TravelPost; onOpen: (post: TravelPost) => void; onRemoved: (id: string) => void }) {
  const until = post.expiresOn ? `${day(post.expiresOn)}까지 보여요` : "";
  if (post.kind === "bookmark") {
    return (
      <li className="shared-card is-bookmark">
        <blockquote>{post.quote}</blockquote>
        <p className="shared-source">
          {post.bookAuthor}, 《{post.bookTitle}》
        </p>
        {post.body && <p className="shared-body">{post.body}</p>}
        <p className="shared-meta">
          {post.nickname}, {day(post.createdOn)}
          {until ? `, ${until}` : ""}
        </p>
        {!post.mine && <KeepQuote post={post} />}
        <PostTools post={post} onRemoved={onRemoved} />
      </li>
    );
  }
  if (post.kind === "lock") {
    return (
      <li className="shared-card is-lock">
        <span className="shared-lock" style={{ background: post.lockColor ?? "#A88BD9" }} aria-hidden="true" />
        <p className="shared-body">{post.body}</p>
        <p className="shared-meta">
          {post.nickname}, {day(post.createdOn)}
          {until ? `, ${until}` : ""}
        </p>
        <PostTools post={post} onRemoved={onRemoved} />
      </li>
    );
  }
  const label = "";
  return (
    <li className={`shared-card is-${post.kind}`}>
      {post.thumbUrl ? (
        <button type="button" className="shared-photo" onClick={() => onOpen(post)} aria-label={`${post.nickname}의 사진 크게 보기`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={post.thumbUrl} alt={post.body || `${post.nickname} 여행자가 건넨 남산 사진`} loading="lazy" />
        </button>
      ) : (
        <div className="shared-photo is-sound" aria-hidden="true">
          <span>소리로 건넨 발견</span>
        </div>
      )}
      {label && <p className="shared-kind">{label}</p>}
      {post.body && <p className="shared-body">{post.body}</p>}
      {post.audioUrl && <SoundPlayer src={post.audioUrl} seconds={post.audioSeconds} label={`${post.nickname}의 녹음`} />}
      <p className="shared-meta">
        {post.nickname}, {post.source === "album" && post.place ? `${post.place}, ` : ""}
        {day(post.kind === "forest" ? post.createdOn : post.visitedOn)}
        {until ? `, ${until}` : ""}
      </p>
      <PostTools post={post} onRemoved={onRemoved} />
    </li>
  );
}

/** 사진 한 장 고르기. 줄인 사진을 미리 보여 준다. */
function PhotoPick({ value, onChange, required }: { value: PreparedPhoto | null; onChange: (photo: PreparedPhoto | null) => void; required: boolean }) {
  const [preview, setPreview] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const pick = async (file: File) => {
    setBusy(true);
    const prepared = await preparePhoto(file);
    setBusy(false);
    if (!prepared) {
      setMessage("사진을 읽지 못했어요. 다른 사진을 골라 주세요.");
      return;
    }
    setMessage("");
    setPreview(URL.createObjectURL(prepared.thumb));
    onChange(prepared);
  };

  return (
    <div className="shared-pick">
      {value && preview ? (
        <figure className="shared-preview">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt="고른 사진 미리 보기" />
          <figcaption>
            <button
              type="button"
              className="button-quiet is-small"
              onClick={() => {
                setPreview(null);
                onChange(null);
              }}
            >
              다른 사진 고르기
            </button>
          </figcaption>
        </figure>
      ) : (
        <label className="button-quiet is-small file-button">
          {busy ? "사진을 줄이는 중" : required ? "사진 고르기" : "사진 고르기(선택)"}
          <input
            type="file"
            accept="image/*"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void pick(file);
            }}
          />
        </label>
      )}
      {message && (
        <p className="note" role="alert">
          {message}
        </p>
      )}
    </div>
  );
}

function Compose({ kind, onSent }: { kind: SharedKind; onSent: (post: TravelPost) => void }) {
  const t = TEXT[kind];
  const id = useId();
  const nickname = useGame((s) => s.profile.nickname).trim().slice(0, L.nickname) || "여행자";
  const [body, setBody] = useState("");
  const [visitedOn, setVisitedOn] = useState(todayLocal);
  const [bookTitle, setBookTitle] = useState("");
  const [bookAuthor, setBookAuthor] = useState("");
  const [quote, setQuote] = useState("");
  const [color, setColor] = useState<string>(LOCK_COLORS[0]);
  const [photo, setPhoto] = useState<PreparedPhoto | null>(null);
  const [consent, setConsent] = useState(false);
  const [checks, setChecks] = useState<boolean[]>(() => POSTCARD_CHECKS.map(() => false));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const withMedia = kind === "forest" || kind === "postcard";
  const bodyMax = kind === "lock" ? L.lock : kind === "bookmark" ? L.thought : L.story;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    // 무엇이 빠졌는지 서버에 보내기 전에 먼저 알려 준다.
    if (withMedia && !photo) return setError(kind === "forest" ? "남길 사진을 한 장 골라 주세요." : "건넬 사진을 골라 주세요.");
    if (kind === "bookmark" && (!bookTitle.trim() || !bookAuthor.trim() || !quote.trim())) return setError("책 제목, 저자, 옮긴 문장을 모두 적어 주세요.");
    if (kind === "lock" && !body.trim()) return setError("자물쇠에 적을 마음을 한 줄 남겨 주세요.");
    if (kind === "postcard" && checks.some((c) => !c)) return setError("사진 확인 항목을 모두 읽고 표시해 주세요. 해당하지 않는 항목도 표시하면 됩니다.");
    if (!consent) return setError(TRAVEL_ERRORS.consent);

    const form = new FormData();
    form.set("kind", kind);
    form.set("nickname", nickname);
    form.set("consent", "yes");
    form.set("body", body.trim());
    if (kind === "postcard") form.set("visitedOn", visitedOn);
    if (kind === "forest") {
      // 17차: 숲의 발견은 분류도 장소도 묻지 않고, 보내지도 않는다(서버도 담지 않는다).
      // 찍은 날은 묻지 않되 데이터베이스가 날짜를 받으므로 건넨 날(서울 기준)을 붙인다. 화면에는 보여 주지 않는다.
      form.set("visitedOn", new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10));
    }
    if (withMedia && photo) {
      form.set("photo", photo.photo, "photo.jpg");
      form.set("thumb", photo.thumb, "thumb.jpg");
    }
    if (kind === "bookmark") {
      form.set("bookTitle", bookTitle.trim());
      form.set("bookAuthor", bookAuthor.trim());
      form.set("quote", quote.trim());
    }
    if (kind === "lock") form.set("lockColor", color);

    setBusy(true);
    setError("");
    try {
      const sent = await sendPost(form);
      // 서버의 공개 기간(7일)이 끝나도 내 기록은 남도록, 건넨 자물쇠와 문장을 이 기기에도 함께 남긴다.
      const journal = useJournal.getState();
      if (kind === "lock") journal.addLock({ color, nameA: nickname, nameB: "", message: body.trim() });
      if (kind === "bookmark") journal.addBookmark({ title: bookTitle.trim(), author: bookAuthor.trim(), sentence: quote.trim(), memo: body.trim() });
      onSent(sent);
    } catch (failure) {
      setError(failureText(failure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="shared-form" onSubmit={submit} noValidate>
      {t.composeTitle && <h2 className="shared-subtitle">{t.composeTitle}</h2>}
      {t.composeLead.map((line) => (
        <p key={line}>
          <Lines text={line} />
        </p>
      ))}

      {withMedia && (
        <div className="shared-field">
          {kind === "forest" ? (
            <>
              <span className="shared-label">사진 한 장 고르기</span>
              <span className="note">남산에서 직접 찍은 자연 사진</span>
            </>
          ) : (
            <span className="shared-label">남산에서 직접 찍은 사진</span>
          )}
          <PhotoPick value={photo} onChange={setPhoto} required />
        </div>
      )}

      {/* 17차: 분류 고르기("무엇을 발견했나요?")를 뺐다. 숲길에서 발견한 모든 것을 자유롭게 건넨다. */}

      {kind === "postcard" && (
        <label className="field shared-field">
          <span>찍은 날</span>
          <input type="date" value={visitedOn} max={todayLocal()} onChange={(e) => setVisitedOn(e.target.value)} />
        </label>
      )}

      {kind === "bookmark" && (
        <>
          <label className="field shared-field">
            <span>책 제목</span>
            <input type="text" value={bookTitle} maxLength={L.bookTitle} autoComplete="off" onChange={(e) => setBookTitle(e.target.value)} />
          </label>
          <label className="field shared-field">
            <span>저자</span>
            <input type="text" value={bookAuthor} maxLength={L.bookAuthor} autoComplete="off" onChange={(e) => setBookAuthor(e.target.value)} />
          </label>
          <label className="field shared-field">
            <span>옮긴 문장 (한두 문장, {L.quote}자까지)</span>
            <textarea value={quote} maxLength={L.quote} rows={3} onChange={(e) => setQuote(e.target.value)} />
          </label>
        </>
      )}

      {kind === "lock" && (
        <fieldset className="shared-field shared-choices">
          <legend className="shared-label">자물쇠 색</legend>
          <div className="shared-swatches">
            {LOCK_COLORS.map((hex, index) => (
              <label key={hex} className="shared-swatch">
                <input type="radio" name={`${id}-color`} value={hex} checked={color === hex} onChange={() => setColor(hex)} />
                <span style={{ background: hex }} aria-hidden="true" />
                <span className="visually-hidden">{index + 1}번째 색</span>
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <label className="field shared-field">
        <span>{kind === "lock" ? `자물쇠에 적을 마음 (${bodyMax}자까지)` : kind === "bookmark" ? "이 문장을 고른 까닭 (선택)" : kind === "forest" ? "발견 이야기 (선택)" : "짧은 이야기 (선택)"}</span>
        <textarea
          value={body}
          maxLength={bodyMax}
          rows={kind === "lock" ? 2 : 3}
          placeholder={kind === "forest" ? "어떤 순간에 발견했나요?\n짧은 이야기를 남겨주세요." : undefined}
          onChange={(e) => setBody(e.target.value)}
        />
      </label>

      {kind === "forest" ? (
        // 16차: 지금의 여행자 이름을 그대로 붙인다. 이름을 바꾸는 방법에 관한 긴 설명은 두지 않는다.
        <p className="shared-name">
          발견한 여행자 <strong>{nickname}</strong>
        </p>
      ) : (
        <p className="shared-name">
          건네는 이름: <strong>{nickname}</strong> <span className="note">(더보기의 나의 여행자에서 바꿀 수 있어요)</span>
        </p>
      )}

      {kind === "forest" ? (
        // 16차: 긴 안내를 펼쳐 두지 않고 접어 둔다. 내용(직접 찍은 사진, 얼굴·개인정보, 야생동물의 자리, 확인 뒤 공개, 7일)은 그대로다.
        <>
          <p className="note">사진은 확인을 거쳐 공개되며, 등록한 날부터 {L.keepDays}일간 보관됩니다.</p>
          <details className="shared-fold">
            <summary>사진 등록 안내</summary>
            <ul className="shared-promises">
              {t.promises.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </details>
        </>
      ) : (
        <ul className="shared-promises">
          {t.promises.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
      {kind === "postcard" && (
        <fieldset className="shared-field shared-checks">
          <legend className="shared-label">건네기 전에 확인해 주세요</legend>
          {POSTCARD_CHECKS.map((line, i) => (
            <label key={line} className="check">
              <input type="checkbox" checked={checks[i]} onChange={(e) => setChecks((list) => list.map((v, k) => (k === i ? e.target.checked : v)))} />
              <span>{line}</span>
            </label>
          ))}
          <p className="note">문제가 있는 사진은 다른 여행자가 신고할 수 있고, 관리자가 공개를 멈추거나 지웁니다.</p>
        </fieldset>
      )}
      <label className="check">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>{kind === "forest" ? "사진 등록 안내를 확인하고 공개에 동의합니다." : "위 내용을 확인했고, 다른 여행자에게 공개하는 데 동의합니다."}</span>
      </label>

      {error && (
        <p className="shared-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="button-primary" disabled={busy}>
        {busy ? (kind === "forest" ? "남기는 중" : "건네는 중") : t.send}
      </button>
    </form>
  );
}

export function isTravelKind(value: string | null): value is SharedKind {
  return !!value && value !== "feedback" && TRAVEL_KINDS.includes(value as TravelKind);
}

export function SharedScreen({ kind, atPostbox = false }: { kind: SharedKind; atPostbox?: boolean }) {
  const t = TEXT[kind];
  const closeOverlay = useGame((s) => s.closeOverlay);
  const { state, posts, setPosts, reload } = useTravelPosts(kind);
  const [view, setView] = useState<"browse" | "compose">("browse");
  const [opened, setOpened] = useState<TravelPost | null>(null);
  // 18차 후속: 우체통에 엽서를 넣은 뒤 다시 열면 등록 안내를 한 번 보여 준다.
  const [notice, setNotice] = useState(() => {
    const first = kind === "postcard" ? usePostbox.getState().notice : "";
    if (first) usePostbox.getState().setNotice("");
    return first;
  });
  const [praise, setPraise] = useState(false);
  // 17차: 숲의 발견은 분류 없이 전체를 한 목록으로 본다(16차의 분류 고르기를 뺐다).
  const shown = posts;

  const onSent = (post: TravelPost) => {
    setPosts((list) => [post, ...list]);
    setNotice(kind === "forest" ? "발견을 남겼어요. 관리자가 확인한 뒤 다른 여행자에게 보입니다." : "건넸어요. 관리자가 확인한 뒤 다른 여행자에게 보입니다.");
    // 17차(지시 8-5 "숲의 발견"): 발견을 실제로 건넨 뒤에만 날다람쥐(남산골 밤주먹)가 한마디 한다(창 안, 그리고 창을 닫은 뒤 머리 위 말풍선).
    if (kind === "forest") {
      setPraise(true);
      cheerSquirrel(SQUIRREL_LINES.forest);
    }
    setView("browse");
  };
  const onRemoved = (id: string) => {
    setPraise(false);
    setPosts((list) => list.filter((p) => p.id !== id));
    setNotice("지웠어요.");
  };

  return (
    <Cover title={t.place} onBack={closeOverlay} backLabel="돌아가기">
      {/* 이 표시가 있으면 둘러보기 목록이 넓게 펼쳐진다(shared.css). */}
      <span className="shared-wide" hidden />
      <h1>{t.headline}</h1>
      {t.copy && <p className="shared-copy">{t.copy}</p>}
      <p className="page-lead">
        <Lines text={t.lead} />
      </p>

      <div className="choice-row shared-tabs" role="group" aria-label={t.title}>
        <button type="button" className="choice" aria-pressed={view === "browse"} onClick={() => setView("browse")}>
          {t.browse}
        </button>
        <button type="button" className="choice" aria-pressed={view === "compose"} onClick={() => setView("compose")}>
          {t.compose}
        </button>
      </div>

      {notice && view === "browse" && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}
      {praise && view === "browse" && (
        <p className="shared-praise">
          <span>{SQUIRREL_NAME}</span> {SQUIRREL_LINES.forest}
        </p>
      )}

      {view === "browse" && (
        <section aria-label={t.browseTitle ?? t.browse}>
          {t.browseTitle && <h2 className="shared-subtitle">{t.browseTitle}</h2>}
          {state === "loading" && <p className="note">불러오는 중</p>}
          {state === "offline" && (
            <div className="shared-empty">
              <p>지금은 서버에 연결하지 못해 여행자들이 남긴 것을 보여 드릴 수 없어요. 온라인 남산의 다른 곳은 그대로 이용할 수 있습니다.</p>
              <button type="button" className="button-quiet is-small" onClick={reload}>
                다시 불러오기
              </button>
            </div>
          )}
          {state === "ready" && posts.length === 0 && (
            <div className="shared-empty">
              <p>{t.empty}</p>
              <button type="button" className="button-quiet is-small" onClick={() => setView("compose")}>
                {t.compose}
              </button>
            </div>
          )}
          {state === "ready" && shown.length > 0 && (
            <ul className={`shared-list is-${kind}`}>
              {shown.map((post) => (
                <PostCard key={post.id} post={post} onOpen={setOpened} onRemoved={onRemoved} />
              ))}
            </ul>
          )}
          {kind === "postcard" ? (
            <p className="note">엽서는 우체통에 넣은 때부터 {POSTCARD_SHOW_DAYS}일 동안 보입니다. 새 엽서의 사진은 여행자가 산넘어산 안에서 찍은 사진입니다.</p>
          ) : hasMedia(kind) ? (
            <p className="note">사진은 건넨 때부터 {L.keepDays}일 동안 보입니다. 실제 남산에서 찍었다는 것은 건넨 여행자의 확인에 따릅니다.</p>
          ) : (
            <p className="note">
              건넨 때부터 {L.keepDays}일 동안 보입니다. {kind === "bookmark" ? "오래 간직하고 싶은 문장은 내 책갈피에 담아 두세요." : "내가 건 자물쇠는 내 기기의 사랑의 자물쇠에 계속 남습니다."}
            </p>
          )}
          {kind === "bookmark" && <p className="note">옮긴 문장의 저작권은 각 책의 저자와 출판사에 있습니다.</p>}
        </section>
      )}

      {view === "compose" &&
        (kind !== "postcard" ? (
          <Compose kind={kind} onSent={onSent} />
        ) : atPostbox ? (
          // 18차 후속(지시 22): 엽서는 우체통 앞에서만, 나의 여행 사진첩의 사진으로 쓴다(실물 사진을 받지 않는다).
          <PostcardCompose
            onPosted={() =>
              playPostDrop({
                close: closeOverlay,
                reopen: () => useGame.getState().openOverlay("postbox"),
                hold: (on) => {
                  live.holding = on ? "postcard" : null;
                },
                toast: (text) => useGame.getState().showToast(text),
                refresh: () => useFeed.getState().load("postcard"),
              })
            }
          />
        ) : (
          <p className="shared-empty">엽서는 산 위 승강장(남산케이블카)의 사진 우체통 앞에서, 나의 여행 사진첩의 사진으로 넣을 수 있어요.</p>
        ))}

      {opened && <PostcardView post={opened} onClose={() => setOpened(null)} />}
    </Cover>
  );
}
