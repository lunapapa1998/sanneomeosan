"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { useGame } from "@/game/core/store";
import { EXHIBITIONS, getRegion, isExhibitionOpen, MAGAZINE_THEME, ORIGINALS, REGIONS, regionOfPlace } from "@/features/regions/content";
import { EssayView, ExhibitionView, PlaceView, RegionView } from "@/features/regions/Magazine";
import { BRAND } from "@/lib/brand";
import { BRAND_ASSETS } from "@/lib/brandAssets";
import { useJournal } from "@/lib/journal";
import { InviteView } from "./InviteView";
import { redeemable, unlockedRegionIds } from "./policy";
import { RecordFlow, RESUME_KEY } from "./RecordFlow";

type View =
  | { name: "home" }
  | { name: "record"; id: string }
  | { name: "invite"; id: string }
  | { name: "region"; id: string }
  | { name: "place"; id: string; from?: View }
  | { name: "exhibition"; id: string }
  | { name: "essay"; id: string };

function parseArg(arg: string | null): View {
  if (!arg) return { name: "home" };
  const [name, id] = arg.split(":");
  if ((name === "record" || name === "invite" || name === "region" || name === "place" || name === "exhibition" || name === "essay") && id) {
    return { name, id } as View;
  }
  return { name: "home" };
}

/** 큰 화면의 공통 틀: 위쪽에 돌아가기와 이름, 시연용 표시. */
export function Cover({ title, onBack, backLabel, children }: { title: string; onBack: () => void; backLabel: string; children: ReactNode }) {
  const demo = useJournal((s) => s.mode === "demo");
  return (
    <main className="page is-cover">
      <div className="page-inner">
        <div className="cover-head">
          <button type="button" className="button-quiet is-small" onClick={onBack}>
            {backLabel}
          </button>
          <p className="page-brand">{title}</p>
        </div>
        {demo && (
          <p className="notice" role="note">
            시연용 화면입니다. 여기서 만든 기록과 초대장은 실제 참여 기록과 따로 저장되며, 실제 참여로 치지 않습니다.
          </p>
        )}
        {children}
      </div>
    </main>
  );
}

/**
 * 서울路: 현실 참여 시스템.
 * 시선(발견하고 기록) → 걸음(직접 관찰하고 필요하면 신고) → 초대장(지역 콘텐츠 해금).
 */
export function SeoulloFlow() {
  const closeOverlay = useGame((s) => s.closeOverlay);
  const openOverlay = useGame((s) => s.openOverlay);
  const enterSpace = useGame((s) => s.enterSpace);
  const arg = useGame((s) => s.overlayArg);
  const records = useJournal((s) => s.records);
  const invitations = useJournal((s) => s.invitations);
  const mode = useJournal((s) => s.mode);
  const beginRecord = useJournal((s) => s.beginRecord);
  const updateRecord = useJournal((s) => s.updateRecord);
  const removeRecord = useJournal((s) => s.removeRecord);
  const [view, setView] = useState<View>(() => parseArg(arg));

  const draft = records.find((r) => !r.done);
  const ready = redeemable(records);
  const unlocked = unlockedRegionIds(invitations);
  const home = () => setView({ name: "home" });

  const startRecord = () => {
    const record = beginRecord();
    setView({ name: "record", id: record.id });
  };

  // 시연용: 실제 참여 확인 절차와 분리된, 발표를 위한 지름길. 시연용 저장 공간에서만 쓸 수 있다.
  const demoRecord = () => {
    const record = beginRecord();
    updateRecord(record.id, {
      walk: "together",
      note: "시연용 기록입니다. 실제로 발견한 길이 아닙니다.",
      altText: "시연용 대체 기록입니다. 실제 현장이 아닙니다.",
      location: { status: "inside", district: "시연용", checkedAt: new Date().toISOString() },
      report: "not-needed",
      confirmed: true,
      step: 4,
      done: true,
    });
    setView({ name: "invite", id: record.id });
  };

  if (view.name === "record") {
    return (
      <Cover title={BRAND.seoullo} onBack={home} backLabel="저장하고 나가기">
        <RecordFlow recordId={view.id} onExit={home} onFinished={(id) => setView({ name: "invite", id })} />
      </Cover>
    );
  }
  if (view.name === "invite") {
    return (
      <Cover title={BRAND.invitation} onBack={home} backLabel={`${BRAND.seoullo} 처음으로`}>
        <InviteView recordId={view.id} onOpenRegion={(id) => setView({ name: "region", id })} onHome={home} />
      </Cover>
    );
  }
  if (view.name === "region") {
    return (
      <Cover title={`${BRAND.seoullo} 매거진`} onBack={home} backLabel={`${BRAND.seoullo} 처음으로`}>
        <RegionView regionId={view.id} onOpenPlace={(id) => setView({ name: "place", id, from: view })} onParticipate={startRecord} />
      </Cover>
    );
  }
  if (view.name === "place") {
    const region = regionOfPlace(view.id);
    const back = view.from ?? (region ? ({ name: "region", id: region.id } as View) : ({ name: "home" } as View));
    return (
      <Cover title={`${BRAND.seoullo} 매거진`} onBack={() => setView(back)} backLabel={back.name === "exhibition" ? "기획전으로" : `${region?.name ?? ""} 매거진으로`}>
        <PlaceView placeId={view.id} onParticipate={startRecord} />
      </Cover>
    );
  }
  if (view.name === "exhibition") {
    return (
      <Cover title={`${BRAND.seoullo} 매거진`} onBack={home} backLabel={`${BRAND.seoullo} 처음으로`}>
        <ExhibitionView exhibitionId={view.id} onOpenPlace={(id) => setView({ name: "place", id, from: view })} onParticipate={startRecord} />
      </Cover>
    );
  }

  if (view.name === "essay") {
    return (
      <Cover title={`${BRAND.seoullo} 매거진`} onBack={home} backLabel={`${BRAND.seoullo} 처음으로`}>
        <EssayView essayId={view.id} />
      </Cover>
    );
  }

  return (
    <Cover title={BRAND.service} onBack={closeOverlay} backLabel="남산으로 돌아가기">
      <h1>
        {BRAND_ASSETS.seoulloLogo ? (
          // 확정 로고 원본을 그대로 보여 준다.
          // eslint-disable-next-line @next/next/no-img-element
          <img className="brand-logo" src={BRAND_ASSETS.seoulloLogo} alt={BRAND.seoullo} />
        ) : (
          BRAND.seoullo
        )}
      </h1>
      <p className="brand-message">{BRAND.messages.seoullo}</p>
      <p className="brand-lines">
        {BRAND.seoulloLines.map((line) => (
          <span key={line}>{line}</span>
        ))}
      </p>

      <section aria-labelledby="seoullo-join" className="home-section">
        <h2 id="seoullo-join">{BRAND.beforeCopy}</h2>
        <p>
          서울의 길에서 직접 발견한 것을 기록하면 {BRAND.invitation}을 받습니다. 고쳐야 할 길뿐 아니라 잘 만들어진 길을 발견하는 것도 참여입니다.
          온라인 남산은 참여하지 않아도 언제나 자유롭게 이용할 수 있습니다.
        </p>
        <div className="flow-actions">
          <button type="button" className="button-primary" onClick={startRecord}>
            {draft ? "쓰던 기록 이어서 하기" : `${BRAND.sight} 시작하기`}
          </button>
          {draft && (
            <button type="button" className="button-quiet" onClick={() => removeRecord(draft.id)}>
              쓰던 기록 지우기
            </button>
          )}
        </div>
        {ready.length > 0 && (
          <div className="result is-ok">
            <p className="result-title">초대장으로 바꿀 수 있는 기록이 {ready.length}건 있습니다.</p>
            <button type="button" className="button-primary is-small" onClick={() => setView({ name: "invite", id: ready[0].id })}>
              {BRAND.invitation} 받기
            </button>
          </div>
        )}
        {mode === "demo" && (
          <p>
            <button type="button" className="button-quiet is-small" onClick={demoRecord}>
              시연용 초대장 받기
            </button>
          </p>
        )}
      </section>

      <section aria-labelledby="seoullo-magazine" className="home-section">
        <h2 id="seoullo-magazine">{BRAND.seoullo} 매거진</h2>
        {MAGAZINE_THEME && (
          <div className="mag-theme">
            <p className="mag-theme-title">{MAGAZINE_THEME.title}</p>
            <p className="mag-theme-lines">
              {MAGAZINE_THEME.lines.map((line) => (
                <span key={line}>{line}</span>
              ))}
            </p>
          </div>
        )}
        <ul className="region-list">
          {REGIONS.map((r) => {
            const published = r.status === "published";
            const open = unlocked.includes(r.id);
            return (
              <li key={r.id}>
                <button
                  type="button"
                  className={`region-card${published ? "" : " is-soon"}`}
                  style={r.color ? ({ "--tone": r.color } as CSSProperties) : undefined}
                  onClick={() => setView({ name: "region", id: r.id })}
                >
                  <span className="region-volume">{r.volume}</span>
                  <span className="region-name">{r.name}</span>
                  <span className="region-title">{r.title}</span>
                  <span className="region-state">{!published ? "COMING SOON" : open ? "초대장으로 열림" : "초대장이 있으면 이야기가 열립니다"}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {EXHIBITIONS.map((e) => {
          const open = isExhibitionOpen(e, unlocked);
          const names = e.requiresRegionIds.map((id) => getRegion(id)?.name).join("과 ");
          return (
            <button key={e.id} type="button" className="region-card is-exhibition" onClick={() => setView({ name: "exhibition", id: e.id })}>
              <span className="region-volume">{e.label}</span>
              <span className="region-name">{e.title}</span>
              <span className="region-title">에디터 기획전. {e.lead}</span>
              <span className="region-state">{open ? "열림" : `${names}의 초대장을 모두 받으면 열립니다`}</span>
            </button>
          );
        })}
        {ORIGINALS.map((essay) => {
          const cover = essay.photos.find((p) => p.id === essay.spreads[0]?.photos?.[0]);
          return (
            <button key={essay.id} type="button" className="original-card" onClick={() => setView({ name: "essay", id: essay.id })}>
              {cover && (
                // 화보의 첫 사진. 칸에 맞춰 가운데를 보여 줄 뿐 사진 자체는 손대지 않는다.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={cover.src} alt="" width={cover.width} height={cover.height} loading="lazy" decoding="async" />
              )}
              <span className="original-text">
                <span className="region-volume">
                  {essay.label}, {essay.number}
                </span>
                <span className="region-name">{essay.title}</span>
                <span className="region-state">{essay.credit}의 사진 화보. 누구나 볼 수 있습니다.</span>
              </span>
            </button>
          );
        })}
      </section>

      <section aria-labelledby="seoullo-more" className="home-section">
        <h2 id="seoullo-more">더 보기</h2>
        <div className="flow-actions">
          <button type="button" className="button-quiet" onClick={() => openOverlay("journey")}>
            {BRAND.journey}
          </button>
          <button type="button" className="button-quiet" onClick={() => openOverlay("escape")}>
            {BRAND.escape} 다시 보기
          </button>
          <button type="button" className="button-quiet" onClick={() => enterSpace("beyond")}>
            발견 연습하기(가상 공간)
          </button>
        </div>
        <p className="campaign">{BRAND.campaignCopy}</p>
      </section>
    </Cover>
  );
}

/** 외부 신고 채널에 다녀온 뒤 다시 열렸을 때, 쓰던 기록 화면으로 바로 돌아간다. */
export function resumeTarget(): string | null {
  try {
    const id = window.localStorage.getItem(RESUME_KEY);
    if (!id) return null;
    window.localStorage.removeItem(RESUME_KEY);
    const open = useJournal.getState().records.find((r) => r.id === id && !r.done);
    return open ? `record:${open.id}` : null;
  } catch {
    return null;
  }
}
