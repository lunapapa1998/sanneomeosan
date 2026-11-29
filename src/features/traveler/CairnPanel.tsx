"use client";

import { useGame } from "@/game/core/store";
import { CAIRN_MAX } from "@/lib/profile";
import { Cover } from "@/features/seoullo/SeoulloFlow";

/** 돌탑에 담은 개인 소원. 서버로 보내거나 다른 여행자에게 공개하지 않는다. */
export function CairnPanel() {
  const closeOverlay = useGame((s) => s.closeOverlay);
  const profile = useGame((s) => s.profile);
  const updateProfile = useGame((s) => s.updateProfile);

  return (
    <Cover title="산넘어산" onBack={closeOverlay} backLabel="돌아가기">
      <h1>나의 돌탑</h1>
      <p className="page-lead">돌 하나에 당신의 바람을 담아 보세요. 적어 둔 마음은 이 기기에만 간직됩니다.</p>
      <section className="home-section" aria-labelledby="cairn-wish-title">
        <h2 id="cairn-wish-title">나의 소원과 바람</h2>
        <label className="field">
          <span>나만 볼 수 있는 마음</span>
          <textarea
            value={profile.cairnWish}
            maxLength={240}
            rows={5}
            placeholder="지금 바라는 일이나 마음에 담아 두고 싶은 말을 적어 보세요."
            onChange={(event) => updateProfile({ cairnWish: event.target.value })}
          />
        </label>
        <p className="note">이 내용은 공개되지 않으며, 관리자 검수나 공유 절차도 없습니다. 브라우저의 이 기기에 저장됩니다.</p>
        <p className="note" role="status">지금까지 돌 {profile.cairnStones}개를 올렸어요. {profile.cairnStones >= CAIRN_MAX ? "돌탑이 충분히 높아졌습니다." : "다시 길을 걸으며 돌을 더 올릴 수 있어요."}</p>
      </section>
    </Cover>
  );
}
