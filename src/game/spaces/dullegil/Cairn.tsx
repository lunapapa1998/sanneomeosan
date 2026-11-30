"use client";

import { useEffect, useState } from "react";
import { ActivityPanel } from "@/components/ActivityPanel";
import { addCairnStone, attendCairn, useGame } from "@/game/core/store";
import { useJournal } from "@/lib/journal";
import { CAIRN_MAX, WISH_MAX } from "@/lib/profile";
import { DULLEGIL_TEXT as T } from "./content";

/**
 * 나의 돌탑(15차, 16차에 문구와 여러 줄 소원): 소원을 적고 돌을 하나씩 올린다. 돌탑은 하나뿐이고, 다른 여행자와 나누지 않는다.
 * 소원과 돌의 수는 이 기기에만 저장한다. 서버로 보내는 것이 없다.
 * 새 소원을 빌고 싶으면 허물고 새로 올린다. 허문 돌탑의 소원은 나만의 기록(나의 여정)에 남는다.
 */
export function CairnBody() {
  const stones = useGame((s) => s.profile.cairnStones);
  const wish = useGame((s) => s.profile.cairnWish);
  const updateProfile = useGame((s) => s.updateProfile);
  const keepWish = useJournal((s) => s.keepWish);
  const [confirming, setConfirming] = useState(false);
  const full = stones >= CAIRN_MAX;

  const startOver = () => {
    // 지금까지의 소원과 돌의 수를 간직한 뒤, 돌탑을 비운다.
    keepWish(wish, stones);
    updateProfile({ cairnStones: 0, cairnWish: "" });
    setConfirming(false);
  };

  // 핵심 카피는 "쌓여서" 뒤에서 줄을 나눈다(16차 확정안의 줄바꿈). 문장은 원문 그대로다.
  const cut = T.cairn.guide.indexOf("쌓여서") + "쌓여서".length;
  return (
    <div className="cairn">
      <p className="cairn-copy">
        {T.cairn.guide.slice(0, cut)}{" "}
        <br />
        {T.cairn.guide.slice(cut).trim()}
      </p>
      <label className="field cairn-wish">
        <span>마음속 소원 (선택)</span>
        <textarea
          value={wish}
          maxLength={WISH_MAX}
          rows={2}
          autoComplete="off"
          placeholder="마음속에 간직한 소원이 있나요?"
          onChange={(e) => updateProfile({ cairnWish: e.target.value })}
          // 휴대전화의 자판이 올라와도 적는 칸이 가려지지 않게 화면 안으로 끌어온다.
          onFocus={(e) => {
            const box = e.currentTarget;
            setTimeout(() => box.scrollIntoView({ block: "nearest" }), 300);
          }}
        />
      </label>
      <p className="note">소원과 돌탑은 나만의 비밀로 간직돼요. 이 기기에만 저장됩니다.</p>
      <div className="cairn-act">
        <p className="cairn-count" role="status">
          마음을 담은 돌 {stones}개
        </p>
        <button type="button" className="button-primary is-small" disabled={full} onClick={addCairnStone}>
          {T.cairn.label}
        </button>
      </div>
      {full && <p className="note">돌탑이 충분히 높아졌어요.</p>}
      {(stones > 0 || wish) &&
        (confirming ? (
          <div className="result" role="group" aria-label="돌탑을 허물까요?">
            <p className="result-title">지금까지 쌓은 돌탑을 허물고 새로운 소원을 시작할까요?</p>
            <p className="note">이전 소원은 나만의 기록으로 간직됩니다.</p>
            <div className="flow-actions">
              <button type="button" className="button-primary is-small" onClick={startOver}>
                허물고 새로 시작하기
              </button>
              <button type="button" className="button-quiet is-small" onClick={() => setConfirming(false)}>
                그만두기
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="link-button cairn-reset" onClick={() => setConfirming(true)}>
            허물고 새로 올리기
          </button>
        ))}
    </div>
  );
}

/**
 * 돌탑 곁에 서면 화면 구석에 작게 뜨는 창. 걷는 화면을 가리지 않고, 걸어서 멀어지면 사라진다.
 * 터치 화면에서는 접어 둔 채로 뜬다(돌탑과 날다람쥐의 말풍선을 가리지 않게). 소원을 적으려면 펼친다.
 */
export function CairnPanel() {
  const stones = useGame((s) => s.profile.cairnStones);
  // 16차: 돌탑 창이 떠 있는 동안(돌탑을 쓰는 동안) 날다람쥐가 곁에 와서 머문다. 창이 사라지면 제자리로 돌아간다.
  useEffect(() => {
    attendCairn(true);
    return () => attendCairn(false);
  }, []);
  return (
    <ActivityPanel title={T.cairn.place} collapsedLabel={`${T.cairn.place}, 돌 ${stones}개`} walking>
      <CairnBody />
    </ActivityPanel>
  );
}
