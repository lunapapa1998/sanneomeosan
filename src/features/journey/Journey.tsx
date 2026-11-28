"use client";

import { useState } from "react";
import { useGame } from "@/game/core/store";
import { EXHIBITIONS, getPlace, getRegion, isExhibitionOpen } from "@/features/regions/content";
import { InvitationCard } from "@/features/seoullo/InviteView";
import { unlockedRegionIds } from "@/features/seoullo/policy";
import { Cover } from "@/features/seoullo/SeoulloFlow";
import { ShareButton } from "@/features/seoullo/ShareButton";
import { BRAND, shareRegionTitle, walkInfo } from "@/lib/brand";
import { describeLocation } from "@/lib/geo";
import { useJournal } from "@/lib/journal";
import { deletePhoto, deletePhotos } from "@/lib/photoStore";
import { formatMinutes } from "@/lib/timer";

function day(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * 나의 서울路: 개인 여행 기록. 남산에서 보낸 시간, 참여 기록, 초대장, 발자취를 한곳에서 본다.
 * 여기의 기록은 이 기기에만 있고, 여기서 직접 지울 수 있다(공동 콘텐츠는 각 공간의 화면에서 지운다).
 */
export function Journey() {
  const closeOverlay = useGame((s) => s.closeOverlay);
  const openOverlay = useGame((s) => s.openOverlay);
  const stones = useGame((s) => s.profile.cairnStones);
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
    updateProfile({ nickname: "", cairnStones: 0 });
    setConfirming(false);
  };

  return (
    <Cover title={BRAND.service} onBack={closeOverlay} backLabel="돌아가기">
      <h1>{BRAND.journey}</h1>
      <p className="page-lead">남산에서 보낸 시간과, 서울의 길에서 남긴 기록입니다.</p>

      <section className="home-section" aria-labelledby="j-inv">
        <h2 id="j-inv">{BRAND.invitation}</h2>
        {j.invitations.length === 0 ? (
          <>
            <p>아직 받은 초대장이 없습니다. {BRAND.beforeCopy}</p>
            <button type="button" className="button-quiet is-small" onClick={() => openOverlay("seoullo")}>
              {BRAND.seoullo} 열기
            </button>
          </>
        ) : (
          <>
            <ul className="ticket-list">
              {j.invitations.map((inv) => {
                const region = getRegion(inv.regionId);
                return (
                  <li key={inv.id}>
                    <InvitationCard invitation={inv} />
                    <div className="ticket-actions">
                      <button type="button" className="button-primary is-small" aria-label={`${region?.name ?? ""} 입장하기`} onClick={() => openOverlay("seoullo", `region:${inv.regionId}`)}>
                        입장하기
                      </button>
                      {region && <ShareButton path={`/share/${region.id}`} title={shareRegionTitle(region.name)} text={BRAND.shareRegionLine} className="button-share is-small" />}
                    </div>
                  </li>
                );
              })}
            </ul>
            {EXHIBITIONS.filter((e) => isExhibitionOpen(e, unlockedRegionIds(j.invitations))).map((e) => (
              <div className="journey-entry" key={e.id}>
                <p className="journey-label">{e.label}</p>
                <p className="journey-entry-title">{e.title}</p>
                <p>{e.lead}</p>
                <div className="ticket-actions">
                  <button type="button" className="button-primary is-small" aria-label={`${e.title} 기획전 입장하기`} onClick={() => openOverlay("seoullo", `exhibition:${e.id}`)}>
                    입장하기
                  </button>
                  <ShareButton path="/share/journey" title={e.closing} text={`${e.label} ${e.title}. ${e.lead}`} className="button-share is-small" />
                </div>
              </div>
            ))}
          </>
        )}
      </section>

      <section className="home-section" aria-labelledby="j-rec">
        <h2 id="j-rec">서울의 길에서 남긴 기록</h2>
        {finished.length === 0 ? (
          <p>아직 마친 기록이 없습니다.</p>
        ) : (
          <ul className="foot-list">
            {finished.map((r) => {
              const walk = walkInfo(r.walk);
              return (
                <li key={r.id}>
                  <p className="foot-date">
                    {day(r.createdAt)} {walk ? `${walk.number} ${walk.name}` : ""}
                  </p>
                  <p>{r.note}</p>
                  <p className="note">
                    {r.location.status === "inside" ? `서울 ${r.location.district}` : describeLocation(r.location).title}
                    {", "}
                    {r.hasPhoto ? "사진 있음" : "글로 남김"}
                    {", "}
                    {r.report === "reported" ? "직접 신고함(자기 확인)" : "신고가 필요하지 않음"}
                    {r.invitationId ? ", 초대장으로 바꿈" : ""}
                  </p>
                  <button type="button" className="button-quiet is-small" onClick={() => removeRecord(r.id)}>
                    이 기록과 사진 지우기
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <p className="note">기록을 지워도 이미 받은 초대장과 열린 지역은 그대로 남습니다.</p>
      </section>

      <section className="home-section" aria-labelledby="j-foot">
        <h2 id="j-foot">{BRAND.footprint}</h2>
        {j.footprints.length === 0 ? (
          <p>아직 남긴 발자취가 없습니다. 매거진의 장소 화면에서 남길 수 있습니다.</p>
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

      <section className="home-section" aria-labelledby="j-namsan">
        <h2 id="j-namsan">{BRAND.world}에서</h2>
        <dl className="summary">
          <div>
            <dt>비우다</dt>
            <dd>
              명상 {j.meditations.length}번, {formatMinutes(meditation)}. 돌탑에 올린 돌 {stones}개
            </dd>
          </div>
          <div>
            <dt>채우다</dt>
            <dd>
              공부 {j.studies.length}번, {formatMinutes(study)}. 저장한 문장 {j.bookmarks.length}개
            </dd>
          </div>
          <div>
            <dt>남기다</dt>
            <dd>남긴 자물쇠 {j.locks.length}개</dd>
          </div>
        </dl>
      </section>

      <section className="home-section" aria-labelledby="j-data">
        <h2 id="j-data">기록의 보관과 삭제</h2>
        <p>
          여기에 보이는 기록은 이 기기의 브라우저에만 저장됩니다. 서버로 가는 것은 함께 걷는 동안의 이름·옷차림·자리(저장하지 않음)와, 직접 건넨 숲의 발견·책갈피·자물쇠·사진뿐입니다. 브라우저 데이터를 지우거나 기기를 바꾸면 기록과 초대장이
          사라질 수 있습니다.
        </p>
        {confirming ? (
          <div className="result">
            <p className="result-title">참여 기록, 사진, 초대장, 발자취, 남산에서의 기록과 이름이 모두 지워집니다. 되돌릴 수 없습니다.</p>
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
            이 기기의 기록 모두 지우기
          </button>
        )}
      </section>
    </Cover>
  );
}
