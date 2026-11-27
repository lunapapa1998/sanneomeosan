"use client";

import { useState } from "react";
import { BRAND } from "@/lib/brand";

/**
 * 서울路 건네기: 지역 초대장이나 기획전을 다른 사람에게 링크로 건넨다.
 * 건네는 것은 미리보기 화면의 주소다. 초대장 자체가 넘어가지 않으며, 받은 사람의 지역이 열리지도 않는다
 * (지역은 자기 기기에 쌓인 현실 참여 기록으로만 열린다).
 * 휴대전화의 기본 공유 창을 먼저 쓰고, 없으면 링크를 복사한다. 복사도 안 되면 링크를 직접 보여 준다.
 */
export function ShareButton({ path, title, text, className = "button-share" }: { path: string; title: string; text: string; className?: string }) {
  const [state, setState] = useState<{ kind: "idle" | "copied" } | { kind: "manual"; link: string }>({ kind: "idle" });

  const hand = async () => {
    const link = new URL(path, window.location.origin).toString();
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text, url: link });
        return;
      } catch (err) {
        // 공유 창을 그냥 닫은 경우에는 아무것도 하지 않는다.
        if (err instanceof DOMException && err.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(link);
      setState({ kind: "copied" });
    } catch {
      setState({ kind: "manual", link });
    }
  };

  return (
    <div className="share">
      <button type="button" className={className} onClick={hand}>
        {BRAND.share}
      </button>
      <div role="status" aria-live="polite">
        {state.kind === "copied" && <p className="note">링크를 복사했습니다. 건네고 싶은 사람에게 붙여 넣어 주세요.</p>}
        {state.kind === "manual" && (
          <label className="field">
            <span>링크를 자동으로 복사하지 못했습니다. 아래 주소를 직접 복사해 주세요.</span>
            <input type="text" readOnly value={state.link} onFocus={(e) => e.currentTarget.select()} />
          </label>
        )}
      </div>
    </div>
  );
}
