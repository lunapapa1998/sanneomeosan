"use client";

import { useEffect, useId, useState } from "react";
import { NicknameField } from "@/components/NicknameField";
import { useGame } from "@/game/core/store";
import { ALBUM_LIMIT, POSTCARD_EXAMPLES, POSTCARD_MESSAGE_MAX, POSTCARD_SHOW_DAYS, SEASON_NAMES, type AlbumPhoto } from "@/lib/album";
import { NICKNAME_MAX, nicknameLength } from "@/lib/profile";
import { albumError, albumOn, useAlbum } from "./api";

function day(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${y}.${m}.${d}`;
}

/** 엽서 한 장의 모양(미리보기와 사진첩이 함께 쓴다). 사진 위에 글을 굽지 않고 화면에서 그린다. */
export function PostcardFace({ photo, message, nickname, date }: { photo: AlbumPhoto; message: string; nickname: string; date: string }) {
  return (
    <div className="postcard is-preview" aria-label="엽서 미리보기">
      {/* 서버가 잠깐만 열어 준 내 사진의 주소다. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="postcard-photo" src={photo.photoUrl ?? photo.thumbUrl ?? ""} alt={`${photo.place}에서 담은 사진`} />
      <div className="postcard-back">
        <div className="postcard-text">
          {message && <p className="postcard-body">{message}</p>}
          <p className="postcard-from">{nickname}</p>
        </div>
        <div className="postcard-stamp" aria-hidden="true">
          <span>{day(date)}</span>
          <span>{SEASON_NAMES[photo.season]}</span>
        </div>
      </div>
      <p className="postcard-place">
        {photo.place}, {SEASON_NAMES[photo.season]}
      </p>
    </div>
  );
}

type Step = "pick" | "write" | "preview";

/**
 * 18차 후속(지시 22): 사진 우체통 앞에서만 여는 엽서 쓰기.
 * 사진 고르기(나의 여행 사진첩) → 짧은 메시지와 닉네임 → 엽서 미리보기 → 우체통에 넣기. 넣으면 운영자의 사전 승인 없이 공개된다.
 * 휴대전화 갤러리의 사진은 고를 수 없다. 사진첩에는 산넘어산 안에서 찍은 사진만 있다.
 */
export function PostcardCompose({ onPosted }: { onPosted: (photo: AlbumPhoto) => void }) {
  const { state, photos, error, load, post } = useAlbum();
  const profileName = useGame((s) => s.profile.nickname);
  const [step, setStep] = useState<Step>("pick");
  const [picked, setPicked] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [nickname, setNickname] = useState(profileName);
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState("");
  const messageId = useId();

  useEffect(() => {
    if (albumOn()) void load();
  }, [load]);

  const photo = photos.find((p) => p.id === picked) ?? null;
  const [today] = useState(() => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10));
  const nameOk = nickname.trim().length > 0 && nicknameLength(nickname.trim()) <= NICKNAME_MAX;
  const textOk = message.trim().length > 0 && Array.from(message.trim()).length <= POSTCARD_MESSAGE_MAX;

  if (!albumOn()) {
    return <p className="shared-empty">지금은 사진첩을 열 수 없어 엽서를 넣을 수 없어요. 우체통에 걸린 엽서는 그대로 둘러볼 수 있습니다.</p>;
  }

  if (step === "pick") {
    const usable = photos.filter((p) => !p.postcard?.hidden);
    return (
      <section className="postbox-step" aria-label="엽서로 넣을 사진 고르기">
        <h2 className="shared-subtitle">1. 사진 고르기</h2>
        <p className="note">나의 여행 사진첩에서 엽서로 넣을 사진을 한 장 골라 주세요.</p>
        {state === "loading" && <p className="note">사진첩을 불러오는 중</p>}
        {state === "error" && (
          <div className="shared-empty">
            <p>{error}</p>
            <button type="button" className="button-quiet is-small" onClick={() => void load()}>
              다시 불러오기
            </button>
          </div>
        )}
        {state === "ready" && photos.length === 0 && (
          <p className="shared-empty">사진첩이 비어 있어요. 순간 담기로 찍은 사진을 “나의 여행 사진첩에 보관하기”로 담은 뒤, 이 우체통에 엽서로 넣을 수 있어요.</p>
        )}
        {state === "ready" && photos.length > 0 && (
          <>
            <p className="note">
              사진첩 {photos.length}/{ALBUM_LIMIT}장
            </p>
            <ul className="album-grid is-pick" role="radiogroup" aria-label="사진첩의 사진">
              {photos.map((p) => {
                const disabled = !!p.postcard?.hidden;
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={picked === p.id}
                      className="album-pick"
                      disabled={disabled}
                      onClick={() => setPicked(p.id)}
                      aria-label={`${p.takenOn} ${p.place}에서 담은 사진${p.postcard?.showing ? ", 우체통에 걸려 있음" : ""}${disabled ? ", 운영자가 공개를 멈춘 사진" : ""}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={p.thumbUrl ?? p.photoUrl ?? ""} alt="" loading="lazy" />
                      {p.postcard?.showing && <span className="album-tag">우체통에 걸림</span>}
                      {disabled && <span className="album-tag is-muted">공개 멈춤</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        <div className="flow-actions">
          <button type="button" className="button-go" disabled={!photo || usable.length === 0} onClick={() => setStep("write")}>
            이 사진으로 엽서 쓰기
          </button>
        </div>
      </section>
    );
  }

  if (step === "write" && photo) {
    return (
      <section className="postbox-step" aria-label="엽서 쓰기">
        <h2 className="shared-subtitle">2. 엽서 쓰기</h2>
        <div className="postbox-write">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="postbox-thumb" src={photo.thumbUrl ?? photo.photoUrl ?? ""} alt={`${photo.place}에서 담은 사진`} />
          <p className="note">
            {photo.place}, {SEASON_NAMES[photo.season]} · {day(photo.takenOn)}에 담음
          </p>
        </div>
        <label className="field" htmlFor={messageId}>
          <span>
            짧은 메시지 ({Array.from(message).length}/{POSTCARD_MESSAGE_MAX}자)
          </span>
          <textarea id={messageId} rows={2} value={message} maxLength={POSTCARD_MESSAGE_MAX} onChange={(e) => setMessage(e.target.value)} />
        </label>
        <div className="choice-row postbox-examples" role="group" aria-label="메시지 예시">
          {POSTCARD_EXAMPLES.map((text) => (
            <button key={text} type="button" className="choice" onClick={() => setMessage(text)}>
              {text}
            </button>
          ))}
        </div>
        <NicknameField label="엽서에 적을 닉네임" value={nickname} onChange={setNickname} />
        <div className="flow-actions">
          <button type="button" className="button-quiet" onClick={() => setStep("pick")}>
            사진 다시 고르기
          </button>
          <button type="button" className="button-go" disabled={!textOk || !nameOk} onClick={() => setStep("preview")}>
            엽서 미리보기
          </button>
        </div>
      </section>
    );
  }

  if (step === "preview" && photo) {
    const send = async () => {
      setBusy(true);
      setFail("");
      try {
        const saved = await post(photo.id, message.trim(), nickname.trim());
        onPosted(saved);
      } catch (e) {
        setFail(albumError(e));
        setBusy(false);
      }
    };
    return (
      <section className="postbox-step" aria-label="넣기 전에 확인">
        <h2 className="shared-subtitle">3. 엽서 미리보기</h2>
        <PostcardFace photo={photo} message={message.trim()} nickname={nickname.trim()} date={today} />
        <p className="note">
          우체통에 넣으면 다른 여행자들이 바로 볼 수 있어요. 넣은 때부터 {POSTCARD_SHOW_DAYS}일 동안 우체통과 산 위 승강장의 난간에 걸리고, 공개 취소와 사진 삭제는 언제든 할 수 있어요.
        </p>
        {fail && (
          <p className="error" role="alert">
            {fail}
          </p>
        )}
        <div className="flow-actions">
          <button type="button" className="button-quiet" onClick={() => setStep("write")} disabled={busy}>
            고쳐 쓰기
          </button>
          <button type="button" className="button-go" onClick={send} disabled={busy}>
            {busy ? "넣는 중" : "우체통에 넣기"}
          </button>
        </div>
      </section>
    );
  }

  return null;
}
