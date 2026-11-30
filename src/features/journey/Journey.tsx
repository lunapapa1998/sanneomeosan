"use client";

import { useState } from "react";
import { useGame } from "@/game/core/store";
import type { CSSProperties } from "react";
import { BRAND_GREEN, EXHIBITIONS, getPlace, getRegion, isExhibitionOpen, PUBLISHED_REGIONS, toneOf } from "@/features/regions/content";
import { stampedRegionIds } from "@/features/seoullo/policy";
import { reportLabel } from "@/features/seoullo/RecordFlow";
import { Cover } from "@/features/seoullo/SeoulloFlow";
import { stampDay, StampTicket } from "@/features/seoullo/Ticket";
import { BRAND, walkInfo } from "@/lib/brand";
import { placeLabel } from "@/lib/geo";
import { useJournal } from "@/lib/journal";
import { deletePhoto, deletePhotos } from "@/lib/photoStore";
import { formatMinutes } from "@/lib/timer";

function day(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * 나의 여정(15차에 "나의 서울로"에서 이름을 바꿈): 스탬프북과 개인 기록. 받은 스탬프, 길에서 남긴 기록, 발자취, 남산에서 보낸 시간을 한곳에서 본다.
 * 여기의 기록은 이 기기에만 있고, 여기서 직접 지울 수 있다(공동 콘텐츠는 각 공간의 화면에서 지운다).
 */
export function Journey() {
  const closeOverlay = useGame((s) => s.closeOverlay);
  const openOverlay = useGame((s) => s.openOverlay);
  const stones = useGame((s) => s.profile.cairnStones);
  const wish = useGame((s) => s.profile.cairnWish);
  const updateProfile = useGame((s) => s.updateProfile);
  const j = useJournal();
  const [confirming, setConfirming] = useState(false);

  const finished = j.records.filter((r) => r.done);
  const meditation = j.meditations.reduce((sum, m) => sum + m.seconds, 0);
  const study = j.studies.reduce((sum, m) => sum + m.seconds, 0);

  const removeRecord = (id: string) => {
    void deletePhoto(id);
    j.removeRecord(id);
  };
  const clearAll = () => {
    void deletePhotos(j.records.map((r) => r.id));
    j.clearAll();
    updateProfile({ nickname: "", cairnStones: 0, cairnWish: "" });
    setConfirming(false);
  };

  return (
    <Cover title={BRAND.service} onBack={closeOverlay} backLabel="돌아가기">
      <h1>{BRAND.journey}</h1>
      <p className="page-lead">내가 발견한 동네와 모은 스탬프, 남긴 기록을 한곳에 모았어요.</p>

      <section className="home-section" aria-labelledby="j-book">
        <h2 id="j-book">{BRAND.stampBook}</h2>
        <p>
          {PUBLISHED_REGIONS.length}곳 가운데 {stampedRegionIds(j.stamps).length}곳의 스탬프를 모았습니다.
        </p>
        <ul className="stamp-book">
          {PUBLISHED_REGIONS.map((region) => {
            const stamp = j.stamps.find((s) => s.regionId === region.id);
            const { tone, ink } = toneOf(region);
            const stampInk = ink === BRAND_GREEN ? "#22382D" : ink;
            return (
              <li key={region.id}>
                <button
                  type="button"
                  className="stamp-slot"
                  style={{ "--tone": tone, "--tone-ink": ink, "--stamp-ink": stampInk } as CSSProperties}
                  aria-label={stamp ? `${region.name} 스탬프 받음, 매거진 열기` : `${region.name} 스탬프 아직 없음, 미션 보기`}
                  onClick={() => openOverlay("seoullo", `region:${region.id}`)}
                >
                  {stamp ? (
                    <span className="stamp-mark">
                      <span className="stamp-mark-name">{region.name}</span>
                      <span className="stamp-mark-day">{stampDay(stamp.acquiredAt)}</span>
                    </span>
                  ) : (
                    <span className="stamp-mark is-blank" />
                  )}
                  <span className="stamp-slot-name">
                    {region.volume.replace(" ", "")} {region.name}
                  </span>
                  <span className="stamp-slot-state">{stamp ? "매거진 열기" : "미션 보기"}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      {j.stamps.length > 0 && (
        <section className="home-section" aria-labelledby="j-tickets">
          <h2 id="j-tickets">스탬프 티켓</h2>
          <ul className="ticket-list">
            {j.stamps.map((stamp) => (
              <li key={stamp.id}>
                <StampTicket region={getRegion(stamp.regionId)} stamp={stamp} />
              </li>
            ))}
          </ul>
          {EXHIBITIONS.filter((e) => isExhibitionOpen(e, stampedRegionIds(j.stamps))).map((e) => (
            <div className="journey-entry" key={e.id}>
              <p className="journey-label">{e.label}</p>
              <p className="journey-entry-title">{e.title}</p>
              <p>{e.lead}</p>
              <div className="ticket-actions">
                <button type="button" className="button-primary is-small" aria-label={`${e.title} 기획전 입장하기`} onClick={() => openOverlay("seoullo", `exhibition:${e.id}`)}>
                  입장하기
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      <section className="home-section" aria-labelledby="j-rec">
        <h2 id="j-rec">나의 발견 기록</h2>
        {finished.length === 0 ? (
          <p>아직 완료한 미션이 없어요. 일상에서 첫 발견을 시작해 보세요.</p>
        ) : (
          <ul className="foot-list">
            {finished.map((r) => {
              const walk = walkInfo(r.walk);
              return (
                <li key={r.id}>
                  <p className="foot-date">
                    {day(r.createdAt)} {walk ? walk.name : ""}
                  </p>
                  <p>{r.note}</p>
                  <p className="note">
                    {[
                      placeLabel(r.location),
                      r.hasPhoto ? "사진 있음" : "글로 남김",
                      walk?.reportable ? `${reportLabel(r.report)}(스스로 표시)` : "",
                      r.stampId ? `${getRegion(r.regionId)?.name ?? ""} 스탬프를 받은 기록` : "",
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                  <button type="button" className="button-quiet is-small" onClick={() => removeRecord(r.id)}>
                    이 기록과 사진 지우기
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {finished.length > 0 && <p className="note">기록을 지워도 이미 받은 스탬프와 열린 이야기는 그대로 남습니다.</p>}
      </section>

      <section className="home-section" aria-labelledby="j-foot">
        <h2 id="j-foot">내가 남긴 발자취</h2>
        {j.footprints.length === 0 ? (
          <p>아직 남긴 기록이 없어요. 매거진에서 마음에 드는 장소를 둘러보고 첫 발자취를 남겨보세요.</p>
        ) : (
          <ul className="foot-list">
            {j.footprints.map((f) => (
              <li key={f.id}>
                <p className="foot-date">
                  {f.visitedOn} {getPlace(f.placeId)?.name}
                </p>
                <button type="button" className="link-button" onClick={() => openOverlay("seoullo", `place:${f.placeId}`)}>
                  보기와 고치기
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 15차: 공간의 동사(비우다·채우다·남기다)로 묶지 않고, 실제로 한 일의 이름으로 적는다. 세는 방식은 그대로다. */}
      <section className="home-section" aria-labelledby="j-namsan">
        <h2 id="j-namsan">남산에서의 기록</h2>
        <dl className="summary">
          <div>
            <dt>명상하기</dt>
            <dd>
              {j.meditations.length}번, {formatMinutes(meditation)}
            </dd>
          </div>
          <div>
            <dt>나의 돌탑</dt>
            <dd>
              쌓은 돌 {stones}개{j.wishes.length > 0 ? `, 간직한 지난 소원 ${j.wishes.length}개` : ""}
            </dd>
          </div>
          <div>
            <dt>몰입하기</dt>
            <dd>
              {j.studies.length}번, {formatMinutes(study)}
            </dd>
          </div>
          <div>
            <dt>저장한 문장</dt>
            <dd>{j.bookmarks.length}개</dd>
          </div>
          <div>
            <dt>사랑의 자물쇠</dt>
            <dd>{j.locks.length}개</dd>
          </div>
        </dl>
        {(wish || j.wishes.length > 0) && (
          <details className="wish-list">
            <summary>돌탑에 담은 소원 보기</summary>
            <ul>
              {wish && (
                <li>
                  <span className="foot-date">지금 쌓는 돌탑, 돌 {stones}개</span>
                  {wish}
                </li>
              )}
              {j.wishes.map((w) => (
                <li key={w.id}>
                  <span className="foot-date">
                    {day(w.at)}에 허문 돌탑, 돌 {w.stones}개
                  </span>
                  {w.wish || "(적지 않은 소원)"}
                </li>
              ))}
            </ul>
          </details>
        )}
      </section>

      <section className="home-section" aria-labelledby="j-data">
        <h2 id="j-data">내 기록은 어디에 저장될까요?</h2>
        <p>스탬프와 개인 기록은 이 기기의 브라우저에 저장됩니다.</p>
        <p>브라우저 데이터를 지우거나 기기를 바꾸면 기록과 스탬프가 사라질 수 있어요.</p>
        <p>함께 걷는 동안 표시되는 이름·옷차림·자리 정보는 별도로 저장하지 않습니다. 숲의 발견·책갈피·자물쇠·사진은 직접 공유한 경우 서버로 전송됩니다.</p>
        {confirming ? (
          <div className="result">
            <p className="result-title">참여 기록, 사진, 스탬프, 발자취, 남산에서의 기록(돌탑의 소원 포함)과 이름이 모두 지워집니다. 되돌릴 수 없습니다.</p>
            <div className="flow-actions">
              <button type="button" className="button-primary is-small" onClick={clearAll}>
                모두 지우기
              </button>
              <button type="button" className="button-quiet is-small" onClick={() => setConfirming(false)}>
                그만두기
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="button-quiet is-small" onClick={() => setConfirming(true)}>
            이 기기에 저장된 기록 모두 삭제하기
          </button>
        )}
      </section>
    </Cover>
  );
}
