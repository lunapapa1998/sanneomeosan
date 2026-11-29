"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { live, useGame } from "@/game/core/store";
import { Cover } from "@/features/seoullo/SeoulloFlow";
import { useJournal } from "@/lib/journal";
import {
  categoryName,
  hasMedia,
  FOREST_AREAS,
  FOREST_CATEGORIES,
  LOCK_COLORS,
  TRAVEL_ERRORS,
  TRAVEL_KINDS,
  TRAVEL_LIMITS as L,
  type TravelKind,
  type TravelPost,
} from "@/lib/travel";
import { removePost, reportPost, sendPost, TravelFailure, useTravelPosts } from "./api";
import { preparePhoto, type PreparedAudio, type PreparedPhoto } from "./media";
import { SoundInput, SoundPlayer } from "./Sound";

/**
 * 여행자들이 함께 남기는 것을 보고 건네는 화면. 네 공간이 같은 틀을 쓰고, 보여 주는 모양만 다르다.
 * 건넨 것은 관리자가 확인한 뒤에 공개된다. 실제 남산에서 찍고 녹음했다는 것은 건넨 사람의 확인에 따른다.
 */

interface KindText {
  place: string;
  title: string;
  headline: string;
  lead: string;
  browse: string;
  compose: string;
  composeLead: string[];
  empty: string;
  send: string;
  promises: string[];
}

const KEEP_WEEK = `관리자가 확인한 뒤 공개되고, 건넨 때부터 ${L.keepDays}일 뒤에 사진·소리와 함께 지워집니다.`;
const KEEP_COPY = `관리자가 확인한 뒤 공개되고, 건넨 때부터 ${L.keepDays}일 뒤에 서버에서 지워집니다. 내 기기에 함께 남긴 기록은 그대로 있습니다.`;

const TEXT: Record<TravelKind, KindText> = {
  forest: {
    place: "남산둘레길, 숲의 관찰소",
    title: "숲의 발견",
    headline: "이번 주, 숲에서 만난 것들.",
    lead: "무심코 지나쳤던 작은 생명들. 누군가 발견한 남산의 자연을 만나보세요.",
    browse: "발견 둘러보기",
    compose: "발견 건네기",
    composeLead: ["잠시 걸음을 멈추고 귀를 기울여 보세요. 당신이 들은 남산의 소리를 다음 여행자에게 전해주세요.", "새의 이름을 몰라도 괜찮아요. 당신의 발견이면 충분합니다."],
    empty: "아직 공개된 발견이 없어요. 남산에서 만난 것을 처음으로 건네 보세요.",
    send: "발견 건네기",
    promises: ["직접 찍거나 녹음한 것입니다.", "다른 사람의 얼굴, 개인정보, 대화가 담겨 있지 않습니다.", "둥지나 굴처럼 야생동물이 사는 정확한 자리를 드러내지 않았습니다.", KEEP_WEEK],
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
    promises: ["남산에서 직접 찍은 사진입니다.", "다른 사람의 얼굴, 개인정보가 담겨 있지 않습니다.", KEEP_WEEK],
  },
};

const REPORT_REASONS = ["다른 사람의 얼굴이나 개인정보가 보여요", "남산과 관계없거나 불편한 내용이에요", "다른 사람의 사진이나 글을 가져온 것 같아요", "야생동물이 사는 자리가 드러나요"];

const STATUS_LABEL = { pending: "확인을 기다리는 중", approved: "공개 중", hidden: "공개가 멈췄어요" } as const;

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

  const remove = async () => {
    setMode("busy");
    try {
      await removePost(post.id);
      onRemoved(post.id);
    } catch (error) {
      setMessage(failureText(error));
      setMode("idle");
    }
  };
  const report = async (reason: string) => {
    setMode("busy");
    try {
      await reportPost(post.id, reason);
      setMode("reported");
      setMessage("신고를 받았어요. 관리자가 확인합니다.");
    } catch (error) {
      setMessage(failureText(error));
      setMode("idle");
    }
  };

  return (
    <div className="shared-tools">
      {post.mine && post.status && <span className={`shared-status is-${post.status}`}>{STATUS_LABEL[post.status]}</span>}
      {mode === "idle" && (
        <button type="button" className="link-button" onClick={() => setMode("asking")}>
          {post.mine ? "지우기" : "신고하기"}
        </button>
      )}
      {mode === "asking" && post.mine && (
        <span className="shared-ask" role="group" aria-label="지울까요?">
          <span>지우면 되돌릴 수 없어요.</span>
          <button type="button" className="link-button" onClick={remove}>
            지울게요
          </button>
          <button type="button" className="link-button" onClick={() => setMode("idle")}>
            그만두기
          </button>
        </span>
      )}
      {mode === "asking" && !post.mine && (
        <span className="shared-ask is-report" role="group" aria-label="신고하는 까닭">
          {REPORT_REASONS.map((reason) => (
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
            {post.kind === "forest" && <p className="postcard-kind">{[categoryName(post.category), post.area].filter(Boolean).join(", ")}</p>}
            {post.body && <p className="postcard-body">{post.body}</p>}
            <p className="postcard-from">{post.nickname}</p>
          </div>
          <div className="postcard-stamp" aria-hidden="true">
            <span>{day(post.visitedOn)}</span>
            <span>남산</span>
          </div>
        </div>
        {post.audioUrl && <SoundPlayer src={post.audioUrl} seconds={post.audioSeconds} label={`${post.nickname}의 녹음`} />}
        <div className="row postcard-actions">
          <span className="note">{post.visitedOn ? `${day(post.visitedOn)}에 만난 남산` : ""}</span>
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
  const label = post.kind === "forest" ? [categoryName(post.category), post.area].filter(Boolean).join(", ") : "";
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
        {post.nickname}, {day(post.visitedOn)}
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

function Compose({ kind, onSent }: { kind: TravelKind; onSent: (post: TravelPost) => void }) {
  const t = TEXT[kind];
  const id = useId();
  const nickname = useGame((s) => s.profile.nickname).trim().slice(0, L.nickname) || "여행자";
  const [body, setBody] = useState("");
  const [category, setCategory] = useState<string>("bird");
  const [area, setArea] = useState<string>(FOREST_AREAS[0]);
  const [visitedOn, setVisitedOn] = useState(todayLocal);
  const [bookTitle, setBookTitle] = useState("");
  const [bookAuthor, setBookAuthor] = useState("");
  const [quote, setQuote] = useState("");
  const [color, setColor] = useState<string>(LOCK_COLORS[0]);
  const [photo, setPhoto] = useState<PreparedPhoto | null>(null);
  const [audio, setAudio] = useState<PreparedAudio | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const withMedia = kind === "forest" || kind === "postcard";
  const bodyMax = kind === "lock" ? L.lock : kind === "bookmark" ? L.thought : L.story;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    // 무엇이 빠졌는지 서버에 보내기 전에 먼저 알려 준다.
    if (kind === "forest" && !photo && !audio) return setError("사진이나 소리 가운데 하나는 담아 주세요.");
    if (kind === "postcard" && !photo) return setError("건넬 사진을 골라 주세요.");
    if (kind === "bookmark" && (!bookTitle.trim() || !bookAuthor.trim() || !quote.trim())) return setError("책 제목, 저자, 옮긴 문장을 모두 적어 주세요.");
    if (kind === "lock" && !body.trim()) return setError("자물쇠에 적을 마음을 한 줄 남겨 주세요.");
    if (!consent) return setError(TRAVEL_ERRORS.consent);

    const form = new FormData();
    form.set("kind", kind);
    form.set("nickname", nickname);
    form.set("consent", "yes");
    form.set("body", body.trim());
    if (withMedia) form.set("visitedOn", visitedOn);
    if (kind === "forest") {
      form.set("category", category);
      form.set("area", area);
      if (audio) form.set("audio", audio.wav, "audio.wav");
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
      {t.composeLead.map((line) => (
        <p key={line}>{line}</p>
      ))}

      {withMedia && (
        <div className="shared-field">
          <span className="shared-label">{kind === "forest" ? "자연 사진" : "남산에서 직접 찍은 사진"}</span>
          <PhotoPick value={photo} onChange={setPhoto} required={kind === "postcard"} />
        </div>
      )}

      {kind === "forest" && (
        <>
          <div className="shared-field">
            <span className="shared-label">숲의 소리 (30초까지, 선택)</span>
            <SoundInput value={audio} onChange={setAudio} />
          </div>
          <fieldset className="shared-field shared-choices">
            <legend className="shared-label">무엇을 만났나요?</legend>
            <div className="choice-row">
              {FOREST_CATEGORIES.map((c) => (
                <button key={c.id} type="button" className="choice" aria-pressed={category === c.id} onClick={() => setCategory(c.id)}>
                  {c.name}
                </button>
              ))}
            </div>
          </fieldset>
          <label className="field shared-field">
            <span>남산의 어디쯤이었나요?</span>
            <select value={area} onChange={(e) => setArea(e.target.value)}>
              {FOREST_AREAS.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </label>
        </>
      )}

      {withMedia && (
        <label className="field shared-field">
          <span>{kind === "forest" ? "만난 날" : "찍은 날"}</span>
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
        <span>{kind === "lock" ? `자물쇠에 적을 마음 (${bodyMax}자까지)` : kind === "bookmark" ? "이 문장을 고른 까닭 (선택)" : "짧은 이야기 (선택)"}</span>
        <textarea value={body} maxLength={bodyMax} rows={kind === "lock" ? 2 : 3} onChange={(e) => setBody(e.target.value)} />
      </label>

      <p className="shared-name">
        건네는 이름: <strong>{nickname}</strong> <span className="note">(더보기의 나의 여행자에서 바꿀 수 있어요)</span>
      </p>

      <ul className="shared-promises">
        {t.promises.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <label className="check">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>위 내용을 확인했고, 다른 여행자에게 공개하는 데 동의합니다.</span>
      </label>

      {error && (
        <p className="shared-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="button-primary" disabled={busy}>
        {busy ? "건네는 중" : t.send}
      </button>
    </form>
  );
}

export function isTravelKind(value: string | null): value is TravelKind {
  return !!value && TRAVEL_KINDS.includes(value as TravelKind);
}

export function SharedScreen({ kind }: { kind: TravelKind }) {
  const t = TEXT[kind];
  const closeOverlay = useGame((s) => s.closeOverlay);
  const { state, posts, setPosts, reload } = useTravelPosts(kind);
  const [view, setView] = useState<"browse" | "compose">("browse");
  const [opened, setOpened] = useState<TravelPost | null>(null);
  const [notice, setNotice] = useState("");

  const onSent = (post: TravelPost) => {
    setPosts((list) => [post, ...list]);
    setNotice("건넸어요. 관리자가 확인한 뒤 다른 여행자에게 보입니다.");
    setView("browse");
  };
  const onRemoved = (id: string) => {
    setPosts((list) => list.filter((p) => p.id !== id));
    setNotice("지웠어요.");
  };

  return (
    <Cover title={t.place} onBack={closeOverlay} backLabel="돌아가기">
      {/* 이 표시가 있으면 둘러보기 목록이 넓게 펼쳐진다(shared.css). */}
      <span className="shared-wide" hidden />
      <h1>{t.headline}</h1>
      <p className="page-lead">{t.lead}</p>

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

      {view === "browse" && (
        <section aria-label={t.browse}>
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
          {state === "ready" && posts.length > 0 && (
            <ul className={`shared-list is-${kind}`}>
              {posts.map((post) => (
                <PostCard key={post.id} post={post} onOpen={setOpened} onRemoved={onRemoved} />
              ))}
            </ul>
          )}
          {hasMedia(kind) ? (
            <p className="note">사진과 소리는 건넨 때부터 {L.keepDays}일 동안 보입니다. 실제 남산에서 찍고 녹음했다는 것은 건넨 여행자의 확인에 따릅니다.</p>
          ) : (
            <p className="note">
              건넨 때부터 {L.keepDays}일 동안 보입니다. {kind === "bookmark" ? "오래 간직하고 싶은 문장은 내 책갈피에 담아 두세요." : "내가 건 자물쇠는 내 기기의 사랑의 자물쇠에 계속 남습니다."}
            </p>
          )}
          {kind === "bookmark" && <p className="note">옮긴 문장의 저작권은 각 책의 저자와 출판사에 있습니다.</p>}
        </section>
      )}

      {view === "compose" && <Compose kind={kind} onSent={onSent} />}

      {opened && <PostcardView post={opened} onClose={() => setOpened(null)} />}
    </Cover>
  );
}
