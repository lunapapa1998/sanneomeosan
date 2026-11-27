"use client";

import { useState, type FormEvent } from "react";
import { ambience } from "@/game/core/ambience";
import { useGame } from "@/game/core/store";
import { BRAND } from "@/lib/brand";
import { NICKNAME_MAX } from "@/lib/profile";
import { OutfitPicker } from "./OutfitPicker";

/**
 * 첫 화면. 살아 있는 남산 위에 이름표 하나만 세운다.
 * 사회적 메시지는 앞세우지 않고, 브랜드 선언문으로 "남산 너머"를 넌지시 알린다.
 */
export function EntryScreen() {
  const profile = useGame((s) => s.profile);
  const profileLoaded = useGame((s) => s.profileLoaded);
  const updateProfile = useGame((s) => s.updateProfile);
  const enter = useGame((s) => s.enter);
  const [draft, setDraft] = useState<string | null>(null);
  const nickname = draft ?? profile.nickname;

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    // 소리는 사용자의 동작 안에서만 시작할 수 있다.
    ambience.setVolume(profile.volume);
    ambience.setEnabled(profile.soundOn);
    enter(nickname, profile.outfit);
  };

  return (
    <div className="entry">
      <h1 className="entry-mark">{BRAND.service}</h1>
      <form className="entry-panel" onSubmit={onSubmit}>
        <p className="entry-question">{BRAND.mainCopy}</p>
        <p className="entry-declaration">
          {BRAND.declaration.map((line) => (
            <span key={line}>{line}</span>
          ))}
        </p>
        {profileLoaded && (
          <>
            <OutfitPicker name="entry-outfit" value={profile.outfit} onChange={(outfit) => updateProfile({ outfit })} />
            <label className="field">
              <span>이름</span>
              <input
                type="text"
                value={nickname}
                maxLength={NICKNAME_MAX}
                placeholder="비워 두어도 괜찮아요"
                autoComplete="off"
                onChange={(e) => setDraft(e.target.value)}
              />
            </label>
          </>
        )}
        <button type="submit" className="button-primary">
          남산으로 떠나기
        </button>
        <p className="entry-note">가입 없이 바로 걷습니다. 고른 색과 이름은 이 기기에만 저장돼요.</p>
      </form>
    </div>
  );
}
