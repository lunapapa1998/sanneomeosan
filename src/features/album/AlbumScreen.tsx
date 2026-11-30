"use client";

import { useEffect, useState } from "react";
import { useGame } from "@/game/core/store";
import { Cover } from "@/features/seoullo/SeoulloFlow";
import { ALBUM_ERRORS, ALBUM_LIMIT, SEASON_NAMES, type AlbumPhoto } from "@/lib/album";
import { albumError, albumOn, useAlbum } from "./api";

function day(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${y}.${m}.${d}`;
}

/** 사진 한 장의 상태 한 줄: 우체통에 걸림, 전시 기간 끝남, 운영자가 공개를 멈춤. */
function postcardLine(photo: AlbumPhoto): string {
  const card = photo.postcard;
  if (!card) return "";
  if (card.hidden) return "신고를 받아 운영자가 공개를 멈춘 엽서예요.";
  if (card.showing) return `우체통에 엽서로 걸려 있어요. ${day(card.showUntil)}까지 보여요.`;
  return "엽서의 전시 기간이 끝났어요. 우체통에서 다시 넣을 수 있어요.";
}

function Detail({ photo, onBack }: { photo: AlbumPhoto; onBack: () => void }) {
  const { remove, unpost } = useAlbum();
  const [asking, setAsking] = useState<"delete" | "unpost" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (job: () => Promise<unknown>, after?: () => void) => {
    setBusy(true);
    setError("");
    try {
      await job();
      setAsking(null);
      after?.();
    } catch (e) {
      setError(albumError(e));
    } finally {
      setBusy(false);
    }
  };
  const card = photo.postcard;
  return (
    <section className="album-detail" aria-label="사진 크게 보기">
      {/* 서버가 잠깐만 열어 준 내 사진의 주소다. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="album-photo" src={photo.photoUrl ?? photo.thumbUrl ?? ""} alt={`${photo.place}에서 담은 사진`} />
      <p className="album-meta">
        {photo.place}, {SEASON_NAMES[photo.season]} · {day(photo.takenOn)}에 담음
      </p>
      {card && (
        <div className="album-card">
          <p className="postcard-body">{card.message}</p>
          <p className="note">
            {card.nickname} · {day(card.postedOn)}에 우체통에 넣음
          </p>
          <p className="note">{postcardLine(photo)}</p>
        </div>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {asking === "delete" ? (
        <div className="album-ask" role="group" aria-label="사진을 삭제할까요?">
          <p>{card?.showing ? "삭제하면 사진첩과 우체통의 전시에서 모두 사라지고 되돌릴 수 없어요." : "삭제하면 되돌릴 수 없어요."}</p>
          <div className="flow-actions">
            <button type="button" className="button-quiet" onClick={() => setAsking(null)} disabled={busy}>
              두기
            </button>
            <button type="button" className="button-go" onClick={() => run(() => remove(photo.id), onBack)} disabled={busy}>
              {busy ? "삭제하는 중" : "삭제"}
            </button>
          </div>
        </div>
      ) : asking === "unpost" ? (
        <div className="album-ask" role="group" aria-label="공개를 취소할까요?">
          <p>우체통의 전시에서 내려가요. 사진은 사진첩에 남아요.</p>
          <div className="flow-actions">
            <button type="button" className="button-quiet" onClick={() => setAsking(null)} disabled={busy}>
              두기
            </button>
            <button type="button" className="button-go" onClick={() => run(() => unpost(photo.id))} disabled={busy}>
              {busy ? "취소하는 중" : "공개 취소"}
            </button>
          </div>
        </div>
      ) : (
        <div className="flow-actions">
          <button type="button" className="button-quiet" onClick={onBack}>
            사진첩으로
          </button>
          {card?.showing && (
            <button type="button" className="button-quiet" onClick={() => setAsking("unpost")}>
              공개 취소
            </button>
          )}
          <button type="button" className="button-quiet" onClick={() => setAsking("delete")}>
            삭제하기
          </button>
        </div>
      )}
    </section>
  );
}

/**
 * 18차 후속(지시 20·21): 나의 여행 사진첩. 순간 담기로 보관한 사진을 본인만 본다(서버, 10장까지).
 * 오래된 사진을 저절로 지우지 않는다. 가득 차면 여기서 한 장을 직접 삭제한다. 엽서로 넣은 사진은 공개 취소도 여기서 한다.
 */
export function AlbumScreen() {
  const closeOverlay = useGame((s) => s.closeOverlay);
  const { state, photos, error, load } = useAlbum();
  const [opened, setOpened] = useState<string | null>(null);

  useEffect(() => {
    if (albumOn()) void load();
  }, [load]);

  const photo = photos.find((p) => p.id === opened) ?? null;

  return (
    <Cover title="나의 여행 사진첩" onBack={closeOverlay} backLabel="돌아가기">
      <h1>나의 여행 사진첩</h1>
      <p className="page-lead">순간 담기로 보관한 사진이에요. 나만 볼 수 있어요.</p>
      {!albumOn() ? (
        <p className="shared-empty">{ALBUM_ERRORS.album_unavailable}</p>
      ) : photo ? (
        <Detail photo={photo} onBack={() => setOpened(null)} />
      ) : (
        <>
          <p className="album-count" aria-live="polite">
            {state === "ready" ? `${photos.length}/${ALBUM_LIMIT}장` : ""}
          </p>
          {state === "loading" && <p className="note">불러오는 중</p>}
          {state === "error" && (
            <div className="shared-empty">
              <p>{error}</p>
              <button type="button" className="button-quiet is-small" onClick={() => void load()}>
                다시 불러오기
              </button>
            </div>
          )}
          {state === "ready" && photos.length === 0 && (
            <p className="shared-empty">아직 보관한 사진이 없어요. 오른쪽 위의 순간 담기로 찍은 뒤 “나의 여행 사진첩에 보관하기”를 눌러 보세요.</p>
          )}
          {state === "ready" && photos.length > 0 && (
            <ul className="album-grid">
              {photos.map((p) => (
                <li key={p.id}>
                  <button type="button" className="album-pick" onClick={() => setOpened(p.id)} aria-label={`${p.takenOn} ${p.place}에서 담은 사진 크게 보기${p.postcard?.showing ? ", 우체통에 걸려 있음" : ""}`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.thumbUrl ?? p.photoUrl ?? ""} alt="" loading="lazy" />
                    {p.postcard?.showing && <span className="album-tag">우체통에 걸림</span>}
                    {p.postcard?.hidden && <span className="album-tag is-muted">공개 멈춤</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="note">
            사진은 최대 {ALBUM_LIMIT}장까지 보관해요. 우체통에 넣은 엽서도 한 장으로 셉니다. 오래된 사진을 저절로 지우지 않으니, 가득 차면 한 장을 직접 삭제해 주세요.
          </p>
          <p className="note">사진첩은 이 브라우저의 여행자 번호로 열려요. 다른 기기나 브라우저에서는 보이지 않고, 브라우저의 사이트 데이터를 지우면 다시 열 수 없어요.</p>
          <p className="note">엽서는 산 위 승강장(남산케이블카)의 사진 우체통 앞에서 넣을 수 있어요.</p>
        </>
      )}
    </Cover>
  );
}
