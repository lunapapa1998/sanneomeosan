"use client";

import { useState, type FormEvent } from "react";
import { ambience } from "@/game/core/ambience";
import { useGame } from "@/game/core/store";
import { BRAND } from "@/lib/brand";
import { BRAND_ASSETS } from "@/lib/brandAssets";
import { TeamStory } from "./TeamStory";
import { useJournal } from "@/lib/journal";
import { NicknameField } from "@/components/NicknameField";
import { randomNickname } from "@/lib/traveler";
import { PlacePicker, type PlaceChoice } from "./PlacePicker";

/**
 * 장소를 골라 떠난다. 첫 화면과 장소 이동이 함께 쓴다.
 * 공간이면 그 공간으로 간다. 남산 너머의 서울이면 남산탈출기를 먼저 만나고(이미 보았다면 건너뛰고),
 * 서울로의 지역 고르기로 간다. 어느 지역으로 갈지는 그 창에서 고른다.
 */
export function useDepart() {
  const enterSpace = useGame((s) => s.enterSpace);
  const openOverlay = useGame((s) => s.openOverlay);
  const escapeSeen = useJournal((s) => s.escapeSeen);
  const depart = (choice: PlaceChoice) => {
    if (choice.kind === "space") enterSpace(choice.id);
    else openOverlay(escapeSeen ? "seoullo" : "escape");
  };
  const label = (choice: PlaceChoice) => (choice.kind === "space" ? "남산으로 떠나기" : "남산 너머의 서울로 떠나기");
  return { depart, label };
}

/**
 * 첫 화면. 살아 있는 3D 남산 위에 입장 창을 띄운다.
 * 가입도, 옷 고르기도 없다. 머물 곳을 고르고 이름만 확인하면 바로 떠난다.
 */
export function EntryScreen({ can3D = true }: { can3D?: boolean }) {
  const profile = useGame((s) => s.profile);
  const profileLoaded = useGame((s) => s.profileLoaded);
  const enter = useGame((s) => s.enter);
  const { depart, label } = useDepart();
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
          {/* 14차: 태그라인("작은 서울을 여행하고, …")은 첫 화면에 내놓지 않는다. 확정된 입장 제목과 소개문만 둔다. */}
          <h1 className="entry2-title">{BRAND.entryTitle}</h1>
          {/* 17차: 세 문장을 한 문장씩 같은 간격으로 둔다(예전에는 앞의 두 문장이 이어 붙고 마지막 문장만 떨어져 간격이 달라 보였다).
              문장은 확정 문구 그대로이고, 마침표 뒤에서 나누기만 한다. 마지막 문장은 늘 따로 한 줄이다. */}
          <p className="entry2-body">
            {[...BRAND.entryBody.split(/(?<=\.)\s+/), BRAND.entryBodyLast].map((line) => (
              <span key={line} className="entry2-line">
                {line}{" "}
              </span>
            ))}
          </p>
        </header>

        <PlacePicker name="entry-place" value={choice} onChange={setChoice} can3D={can3D} />

        {profileLoaded && (
          <div className="entry2-name">
            <NicknameField label="여행자 이름" value={nickname} onChange={setDraft} />
            <button type="button" className="link-button entry2-rename" onClick={() => setDraft(randomNickname())}>
              다른 이름 받기
            </button>
          </div>
        )}

        {/* 떠나기 버튼만 아래에 붙는다. 그 아래의 한 줄은 버튼의 바탕에 덮이지 않게 따로 둔다(예전에는 덮여서 잘려 보였다). */}
        <div className="entry2-go">
          <button type="submit" className="button-go">
            {label(choice)}
          </button>
        </div>
        <p className="entry2-note">가입 없이 바로 떠납니다. 기록은 이 기기에 저장되고, 이름은 같은 공간을 걷는 여행자에게 보여요.</p>

        <details className="entry2-story">
          <summary>{BRAND.teamStory.title}</summary>
          <TeamStory />
        </details>
      </form>
    </div>
  );
}
