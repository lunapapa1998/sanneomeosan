"use client";

import { useState } from "react";
import { getRegion } from "@/features/regions/content";
import { useGame } from "@/game/core/store";
import { BRAND, shareRegionTitle, walkInfo } from "@/lib/brand";
import { HATS, OUTFITS, REWARD_REGION_IDS, regionIdsOf } from "@/lib/traveler";
import { newId, useJournal, type Invitation } from "@/lib/journal";
import { checkEligibility, regionsToUnlock } from "./policy";
import { ShareButton } from "./ShareButton";
import { Ticket } from "./Ticket";

/**
 * 서울路의 초대장. 확정 B안 티켓에 받은 날, 걸음, 발견한 곳, 번호를 적는다.
 * 산넘어산의 참여 기록일 뿐이며, 행정기관의 인증서나 개선 완료 증명이 아니다.
 */
export function InvitationCard({ invitation }: { invitation: Invitation }) {
  const region = getRegion(invitation.regionId);
  const walk = walkInfo(invitation.walk);
  const date = new Date(invitation.issuedAt);
  const issued = `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, "0")}.${String(date.getDate()).padStart(2, "0")}`;

  return (
    <Ticket region={region}>
      <dl className="ticket-facts">
        <div>
          <dt>받은 날</dt>
          <dd>{issued}</dd>
        </div>
        <div>
          <dt>걸음</dt>
          <dd>{walk ? `${walk.number} ${walk.name}` : "기록"}</dd>
        </div>
        <div>
          <dt>발견한 곳</dt>
          <dd>{invitation.district ? `서울 ${invitation.district}` : "서울"}</dd>
        </div>
        <div>
          <dt>번호</dt>
          <dd>{invitation.id.slice(-8).toUpperCase()}</dd>
        </div>
      </dl>
    </Ticket>
  );
}

/** 마친 기록 한 건을 초대장 한 장으로 바꾼다. */
export function InviteView({ recordId, onOpenRegion, onHome }: { recordId: string; onOpenRegion: (regionId: string) => void; onHome: () => void }) {
  const record = useJournal((s) => s.records.find((r) => r.id === recordId));
  const invitations = useJournal((s) => s.invitations);
  const addInvitation = useJournal((s) => s.addInvitation);
  const demo = useJournal((s) => s.mode === "demo");
  const destination = useJournal((s) => s.destination);
  const setDestination = useJournal((s) => s.setDestination);
  const openOverlay = useGame((s) => s.openOverlay);
  // 떠나기 전에 고른 지역이 있으면 그 지역을 먼저 골라 둔다.
  const [choice, setChoice] = useState<string | null>(destination);

  const issued = record?.invitationId ? invitations.find((i) => i.id === record.invitationId) : undefined;
  if (issued) {
    return (
      <div className="flow">
        <h2>{BRAND.afterCopy}</h2>
        <InvitationCard invitation={issued} />
        <div className="result is-ok">
          <p className="result-title">{BRAND.collectionCopy}</p>
          <p>
            {[OUTFITS.find((o) => o.regionId === issued.regionId)?.name + " 티셔츠", HATS.find((h) => h.regionId === issued.regionId)?.name + " 머리 장식"].join("와 ")}이 열렸습니다.
            {REWARD_REGION_IDS.every((id) => regionIdsOf(invitations).includes(id)) ? " 두 지역을 모두 열어 라벤더 티셔츠와 에디터 특별 기획도 함께 열렸습니다." : ""}
          </p>
          <button type="button" className="button-quiet is-small" onClick={() => openOverlay("traveler")}>
            {BRAND.traveler}에서 입어 보기
          </button>
        </div>
        <p className="note">
          이 초대장은 산넘어산의 참여 기록입니다. 행정기관의 인증서나 길이 고쳐졌다는 증명이 아닙니다. 초대장은 이 기기에만 저장되므로, 브라우저
          데이터를 지우거나 기기를 바꾸면 사라질 수 있습니다.
        </p>
        <div className="flow-actions">
          <button type="button" className="button-primary" onClick={() => onOpenRegion(issued.regionId)}>
            {getRegion(issued.regionId)?.name} 매거진 열기
          </button>
          <ShareButton path={`/share/${issued.regionId}`} title={shareRegionTitle(getRegion(issued.regionId)?.name ?? "서울")} text={BRAND.shareRegionLine} />
          <button type="button" className="button-quiet" onClick={onHome}>
            {BRAND.seoullo} 처음으로
          </button>
        </div>
      </div>
    );
  }

  if (!record) {
    return (
      <div className="flow">
        <p>기록을 찾을 수 없습니다.</p>
        <button type="button" className="button-quiet" onClick={onHome}>
          돌아가기
        </button>
      </div>
    );
  }

  const eligibility = checkEligibility(record);
  const options = regionsToUnlock(invitations);

  if (!eligibility.ok) {
    return (
      <div className="flow">
        <h2>기록을 저장했습니다</h2>
        <p>이 기록은 나의 서울路에 남아 있습니다. 다만 아래 조건이 채워지지 않아 초대장으로 바꿀 수는 없습니다.</p>
        <ul className="plain">
          {eligibility.missing.map((m) => (
            <li key={m}>{m}</li>
          ))}
        </ul>
        <button type="button" className="button-quiet" onClick={onHome}>
          {BRAND.seoullo} 처음으로
        </button>
      </div>
    );
  }

  if (options.length === 0) {
    return (
      <div className="flow">
        <h2>이미 발행된 지역을 모두 열었습니다</h2>
        <p>이 기록은 그대로 보관됩니다. 새 지역이 발행되면 이 기록으로 초대장을 받을 수 있습니다.</p>
        <button type="button" className="button-quiet" onClick={onHome}>
          {BRAND.seoullo} 처음으로
        </button>
      </div>
    );
  }

  const issue = () => {
    if (!choice || !record.walk || !options.some((o) => o.id === choice)) return;
    if (destination) setDestination(null);
    addInvitation({
      id: newId("inv"),
      regionId: choice,
      issuedAt: new Date().toISOString(),
      recordId: record.id,
      walk: record.walk,
      district: record.location.district ?? "",
    });
  };

  return (
    <div className="flow">
      <h2>어느 서울로 초대받을까요?</h2>
      <p>기록 한 건으로 초대장 한 장을 받습니다. 한 번 연 지역은 다시 잠기지 않습니다.</p>
      {demo && <p className="notice">시연용 화면입니다. 실제 참여 기록과 따로 저장됩니다.</p>}
      <div className="walk-list" role="radiogroup" aria-label="초대받을 지역">
        {options.map((r) => (
          <label key={r.id} className={`walk-card${choice === r.id ? " is-on" : ""}`}>
            <input type="radio" name="region" checked={choice === r.id} onChange={() => setChoice(r.id)} />
            <span className="walk-number">{r.volume}</span>
            <span className="walk-name">{r.name}</span>
            <span className="walk-desc">{r.title}</span>
          </label>
        ))}
      </div>
      <div className="flow-actions">
        <button type="button" className="button-primary" disabled={!choice || !options.some((o) => o.id === choice)} onClick={issue}>
          {BRAND.invitation} 받기
        </button>
        <button type="button" className="button-quiet" onClick={onHome}>
          나중에 받기
        </button>
      </div>
    </div>
  );
}
