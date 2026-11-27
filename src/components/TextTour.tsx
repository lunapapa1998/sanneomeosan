"use client";

import { useGame } from "@/game/core/store";
import { DULLEGIL_TEXT as T } from "@/game/spaces/dullegil/content";
import { CAIRN_MAX } from "@/lib/profile";

/**
 * 3D 탐색이 어려운 방문자를 위한 대체 경로.
 * 같은 길을 같은 순서로, 글과 버튼만으로 둘러본다.
 */
export function TextTour({ onBack, backLabel }: { onBack?: () => void; backLabel?: string }) {
  const stones = useGame((s) => s.profile.cairnStones);
  const updateProfile = useGame((s) => s.updateProfile);
  const places = [T.seats.sun, T.seats.view, T.seats.rest, T.seats.peak];

  return (
    <main className="page">
      <div className="page-inner">
        <p className="page-brand">산넘어산</p>
        <h1>{T.name}, 글로 걷기</h1>
        <p className="page-lead">
          {T.timeOfDay}의 숲길을 한 바퀴 돕니다. 3D 화면과 같은 길, 같은 자리입니다.
        </p>

        <section aria-labelledby="tour-start">
          <h2 id="tour-start">출발</h2>
          {T.sign.body.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </section>

        <section aria-labelledby="tour-places">
          <h2 id="tour-places">길에서 만나는 자리</h2>
          <ol className="page-list">
            {places.map((p) => (
              <li key={p.place}>
                <h3>{p.place}</h3>
                <p>{p.text}</p>
              </li>
            ))}
            <li>
              <h3>{T.cairn.place}</h3>
              <p>{T.cairn.text}</p>
              <p>
                <button
                  type="button"
                  className="button-quiet"
                  disabled={stones >= CAIRN_MAX}
                  onClick={() => updateProfile({ cairnStones: Math.min(CAIRN_MAX, stones + 1) })}
                >
                  {T.cairn.label}
                </button>{" "}
                <span role="status">{stones > 0 ? `지금까지 ${stones}개를 올렸어요.` : "아직 올린 돌이 없어요."}</span>
              </p>
            </li>
          </ol>
        </section>

        {onBack && (
          <p>
            <button type="button" className="button-primary" onClick={onBack}>
              {backLabel ?? "3D 남산으로 돌아가기"}
            </button>
          </p>
        )}
      </div>
    </main>
  );
}
