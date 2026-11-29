"use client";

import { useState, type FormEvent } from "react";
import { ambience } from "@/game/core/ambience";
import { useGame } from "@/game/core/store";
import { getRegion } from "@/features/regions/content";
import { BRAND } from "@/lib/brand";
import { BRAND_ASSETS } from "@/lib/brandAssets";
import { BrandFamily } from "./BrandFamily";
import { useJournal } from "@/lib/journal";
import { NICKNAME_MAX } from "@/lib/profile";
import { randomNickname, regionIdsOf } from "@/lib/traveler";
import { PlacePicker, type PlaceChoice } from "./PlacePicker";

/**
 * 장소를 골라 떠난다. 첫 화면과 장소 이동이 함께 쓴다.
 * 공간이면 그 공간으로, 스탬프를 받은 지역이면 그 지역의 매거진으로 간다.
 * 아직 스탬프가 없는 지역이면 남산탈출기를 먼저 만나고(이미 보았다면 건너뛰고) 그 지역의 소개와 미션으로 간다.
 */
export function useDepart() {
  const enterSpace = useGame((s) => s.enterSpace);
  const openOverlay = useGame((s) => s.openOverlay);
  const setDestination = useJournal((s) => s.setDestination);
  const stamps = useJournal((s) => s.stamps);
  const escapeSeen = useJournal((s) => s.escapeSeen);
  const unlocked = regionIdsOf(stamps);
  const depart = (choice: PlaceChoice) => {
    if (choice.kind === "space") enterSpace(choice.id);
    else if (unlocked.includes(choice.id)) openOverlay("seoullo", `region:${choice.id}`);
    else {
      // 고른 지역을 기억해 둔다. 남산탈출기가 끝나면 이 지역의 소개와 미션으로 이어진다.
      setDestination(choice.id);
      if (escapeSeen) openOverlay("seoullo", `region:${choice.id}`);
      else openOverlay("escape");
    }
  };
  const label = (choice: PlaceChoice) =>
    choice.kind === "space" ? "남산으로 떠나기" : unlocked.includes(choice.id) ? `${getRegion(choice.id)?.name} 매거진으로 가기` : "남산 너머로 떠나기";
  return { depart, label, unlocked };
}

/**
 * 첫 화면. 살아 있는 3D 남산 위에 입장 창을 띄운다.
 * 가입도, 옷 고르기도 없다. 머물 곳을 고르고 이름만 확인하면 바로 떠난다.
 */
export function EntryScreen({ can3D = true }: { can3D?: boolean }) {
  const profile = useGame((s) => s.profile);
  const profileLoaded = useGame((s) => s.profileLoaded);
  const enter = useGame((s) => s.enter);
  const { depart, label, unlocked } = useDepart();
  const [draft, setDraft] = useState<string | null>(null);
  const [choice, setChoice] = useState<PlaceChoice>({ kind: "space", id: "dullegil" });
  const nickname = draft ?? profile.nickname;

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    // 소리는 사용자의 동작 안에서만 시작할 수 있다.
    ambience.setVolume(profile.volume);
    ambience.setEnabled(profile.soundOn);
    enter(nickname);
    depart(choice);
  };

  return (
    <div className="entry2">
      <form className="entry2-panel" onSubmit={onSubmit}>
        <header className="entry2-head">
          {BRAND_ASSETS.serviceLogo ? (
            // 확정 로고 원본을 그대로 보여 준다.
            // eslint-disable-next-line @next/next/no-img-element
            <img className="entry2-logo" src={BRAND_ASSETS.serviceLogo} alt={BRAND.service} />
          ) : (
            <p className="entry2-brand">{BRAND.service}</p>
          )}
          <h1 className="entry2-title">{BRAND.tagline}</h1>
          <p className="entry2-sub">{BRAND.entryTitle}</p>
          <p className="entry2-body">{BRAND.entryBody}</p>
        </header>

        <PlacePicker name="entry-place" value={choice} onChange={setChoice} unlocked={unlocked} can3D={can3D} />

        {profileLoaded && (
          <div className="entry2-name">
            <label className="field">
              <span>여행자의 이름</span>
              <input type="text" value={nickname} maxLength={NICKNAME_MAX} autoComplete="off" onChange={(e) => setDraft(e.target.value)} />
            </label>
            <button type="button" className="link-button" onClick={() => setDraft(randomNickname())}>
              다른 이름 받기
            </button>
          </div>
        )}

        <button type="submit" className="button-go">
          {label(choice)}
        </button>
        <p className="entry2-note">가입 없이 바로 떠납니다. 기록은 이 기기에 저장되고, 이름은 같은 공간을 걷는 여행자에게 보여요.</p>

        <details className="entry2-story">
          <summary>{BRAND.service} 이야기</summary>
          <p className="entry2-concept">{BRAND.concept}</p>
          <BrandFamily />
          <p className="brand-flow">{BRAND.flow.join(" → ")}</p>
          <p>
            {BRAND.declaration.map((line) => (
              <span key={line}>{line}</span>
            ))}
          </p>
          <p>
            {BRAND.storyLines.map((line) => (
              <span key={line}>{line}</span>
            ))}
            <span>{BRAND.campaignCopy}</span>
          </p>
        </details>
      </form>
    </div>
  );
}
