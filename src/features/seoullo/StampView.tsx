"use client";

import { getRegion } from "@/features/regions/content";
import { useGame } from "@/game/core/store";
import { BRAND } from "@/lib/brand";
import { HATS, OUTFITS, REWARD_REGION_IDS, regionIdsOf } from "@/lib/traveler";
import { useJournal } from "@/lib/journal";
import { StampTicket } from "./Ticket";

/**
 * 미션을 마친 뒤의 화면. 지역을 다시 고르게 하지 않는다.
 * 미션을 시작할 때 고른 지역의 스탬프가 기록을 마치는 순간 이미 찍혀 있고, 여기서는 그것을 보여 준다.
 * 그 지역의 스탬프를 이미 가졌다면 새 스탬프는 없고, 기록만 나의 서울로에 남는다.
 */
export function StampView({ recordId, onOpenRegion, onHome }: { recordId: string; onOpenRegion: (regionId: string) => void; onHome: () => void }) {
  const record = useJournal((s) => s.records.find((r) => r.id === recordId));
  const stamps = useJournal((s) => s.stamps);
  const demo = useJournal((s) => s.mode === "demo");
  const openOverlay = useGame((s) => s.openOverlay);

  if (!record || !record.done) {
    return (
      <div className="flow">
        <p>기록을 찾을 수 없습니다.</p>
        <button type="button" className="button-quiet" onClick={onHome}>
          돌아가기
        </button>
      </div>
    );
  }

  const region = getRegion(record.regionId);
  const stamp = stamps.find((s) => s.id === record.stampId);

  // 이 기록으로 새 스탬프를 받았다.
  if (stamp && region) {
    const outfit = OUTFITS.find((o) => o.regionId === stamp.regionId);
    const hat = HATS.find((h) => h.regionId === stamp.regionId);
    const both = REWARD_REGION_IDS.every((id) => regionIdsOf(stamps).includes(id));
    return (
      <div className="flow">
        <h2>{BRAND.afterCopy}</h2>
        <p className="stamp-got">
          {demo ? "시연용 스탬프입니다. " : ""}
          {region.name} 스탬프를 받았습니다. {region.name}의 이야기가 모두 열렸어요.
        </p>
        <StampTicket region={region} stamp={stamp} />
        <div className="result is-ok">
          <p className="result-title">{BRAND.collectionCopy}</p>
          <p>
            {[outfit && `${outfit.name} 티셔츠`, hat && `${hat.name} 머리 장식`].filter(Boolean).join("와 ")}이 열렸습니다.
            {both ? " 두 지역의 스탬프를 모두 모아 라벤더 티셔츠와 에디터 특별 기획도 함께 열렸습니다." : ""}
          </p>
          <button type="button" className="button-quiet is-small" onClick={() => openOverlay("traveler")}>
            {BRAND.traveler}에서 입어 보기
          </button>
        </div>
        <div className="flow-actions">
          <button type="button" className="button-primary" onClick={() => onOpenRegion(region.id)}>
            {region.name} 매거진 열기
          </button>
          <button type="button" className="button-quiet" onClick={onHome}>
            {BRAND.seoullo} 처음으로
          </button>
        </div>
        <p className="note">스탬프는 이 기기에만 저장됩니다. 브라우저 데이터를 지우거나 기기를 바꾸면 사라질 수 있습니다.</p>
      </div>
    );
  }

  // 그 지역의 스탬프를 이미 가졌거나, 지역 없이 남긴 기록이다. 기록은 남고 스탬프는 늘지 않는다.
  const had = region ? stamps.find((s) => s.regionId === region.id) : undefined;
  return (
    <div className="flow">
      <h2>기록을 남겼습니다</h2>
      {had && region ? (
        <>
          <p>
            {region.name} 스탬프는 이미 가지고 있어요. 스탬프는 지역마다 한 번만 받습니다. 이번 발견은 {BRAND.journey}에 기록으로 남았습니다.
          </p>
          <StampTicket region={region} stamp={had} />
        </>
      ) : (
        <p>이번 발견은 {BRAND.journey}에 기록으로 남았습니다. 지역을 고르고 미션을 시작하면 그 지역의 스탬프로 이어집니다.</p>
      )}
      <div className="flow-actions">
        {region && had && (
          <button type="button" className="button-primary" onClick={() => onOpenRegion(region.id)}>
            {region.name} 매거진 열기
          </button>
        )}
        <button type="button" className="button-quiet" onClick={() => openOverlay("journey")}>
          {BRAND.journey} 보기
        </button>
        <button type="button" className="button-quiet" onClick={onHome}>
          {BRAND.seoullo} 처음으로
        </button>
      </div>
    </div>
  );
}
