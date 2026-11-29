"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import { useGame } from "@/game/core/store";
import { EXHIBITIONS, getRegion, isExhibitionOpen, MAGAZINE_THEME, ORIGINALS, PUBLISHED_REGIONS, REGIONS, regionOfPlace } from "@/features/regions/content";
import { EssayView, ExhibitionView, PlaceView, RegionView } from "@/features/regions/Magazine";
import { BRAND } from "@/lib/brand";
import { BRAND_ASSETS } from "@/lib/brandAssets";
import { useJournal } from "@/lib/journal";
import { finishRecord, stampedRegionIds } from "./policy";
import { RecordFlow, RESUME_KEY } from "./RecordFlow";
import { StampView } from "./StampView";

type View =
  | { name: "home" }
  | { name: "record"; id: string }
  | { name: "stamp"; id: string }
  | { name: "region"; id: string }
  | { name: "place"; id: string; from?: View }
  | { name: "exhibition"; id: string }
  | { name: "essay"; id: string };

function parseArg(arg: string | null): View {
  if (!arg) return { name: "home" };
  const [name, id] = arg.split(":");
  // 예전 주소(invite)로 들어와도 스탬프 화면으로 잇는다.
  if (name === "invite" && id) return { name: "stamp", id };
  if ((name === "record" || name === "stamp" || name === "region" || name === "place" || name === "exhibition" || name === "essay") && id) {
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
            시연용 화면입니다. 여기서 만든 기록과 스탬프는 실제 참여 기록과 따로 저장되며, 실제 참여로 치지 않습니다.
          </p>
        )}
        {children}
      </div>
    </main>
  );
}

/**
 * 서울로: 지역 문화와 새로운 발견.
 * 궁금한 지역을 먼저 고른다 → 그 지역의 미션을 확인한다 → 내가 다니는 길에서 발견하고 기록한다 → 고른 지역의 스탬프를 받는다.
 * 고른 지역은 콘텐츠의 목적지일 뿐이고, 미션을 어디에서 하는지는 묻지 않는다.
 */
export function SeoulloFlow() {
  const closeOverlay = useGame((s) => s.closeOverlay);
  const openOverlay = useGame((s) => s.openOverlay);
  const enterSpace = useGame((s) => s.enterSpace);
  const arg = useGame((s) => s.overlayArg);
  const records = useJournal((s) => s.records);
  const stamps = useJournal((s) => s.stamps);
  const mode = useJournal((s) => s.mode);
  const beginRecord = useJournal((s) => s.beginRecord);
  const updateRecord = useJournal((s) => s.updateRecord);
  const removeRecord = useJournal((s) => s.removeRecord);
  const [view, setView] = useState<View>(() => parseArg(arg));

  const draft = records.find((r) => !r.done);
  const stamped = stampedRegionIds(stamps);
  const home = () => setView({ name: "home" });

  /** 고른 지역의 미션을 시작한다. 쓰던 기록이 있으면 그 기록을 이 지역으로 이어 쓴다. */
  const startRecord = (regionId: string | null) => {
    const record = beginRecord(regionId);
    setView({ name: "record", id: record.id });
  };

  // 시연용: 실제 참여와 분리된, 발표를 위한 지름길. 시연용 저장 공간에서만 쓸 수 있다.
  const demoStamp = (regionId: string) => {
    const record = beginRecord(regionId);
    updateRecord(record.id, {
      walk: "together",
      note: "시연용 기록입니다. 실제로 발견한 길이 아닙니다.",
      altText: "시연용 대체 기록입니다. 실제 현장이 아닙니다.",
      location: { status: "none", label: "시연용" },
      report: "not-needed",
      confirmed: true,
      step: 4,
    });
    finishRecord(record.id);
    setView({ name: "stamp", id: record.id });
  };

  if (view.name === "record") {
    return (
      <Cover title={BRAND.mission} onBack={home} backLabel="저장하고 나가기">
        <RecordFlow recordId={view.id} onExit={home} onFinished={(id) => setView({ name: "stamp", id })} />
      </Cover>
    );
  }
  if (view.name === "stamp") {
    return (
      <Cover title={BRAND.stamp} onBack={home} backLabel={`${BRAND.seoullo} 처음으로`}>
        <StampView recordId={view.id} onOpenRegion={(id) => setView({ name: "region", id })} onHome={home} />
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
        <ExhibitionView exhibitionId={view.id} onOpenPlace={(id) => setView({ name: "place", id, from: view })} onOpenRegion={(id) => setView({ name: "region", id })} />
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

  const draftRegion = getRegion(draft?.regionId);
  const soon = REGIONS.filter((r) => r.status !== "published");

  return (
    <Cover title={BRAND.service} onBack={closeOverlay} backLabel="남산으로 돌아가기">
      {/* 14차: 장소 이동의 "남산 너머의 서울로" 카드로 들어오는 독립된 지역 고르기 화면. 제목과 설명은 그 카드와 같다. */}
      <h1>{BRAND.beyondCard}</h1>
      <p className="page-lead beyond-lead">{BRAND.beyondLead}</p>
      {BRAND_ASSETS.seoulloLogo && (
        // 확정 로고 원본이 연결되어 있으면 그대로 보여 준다.
        // eslint-disable-next-line @next/next/no-img-element
        <img className="brand-logo" src={BRAND_ASSETS.seoulloLogo} alt={BRAND.seoullo} />
      )}
      <p className="brand-message">{BRAND.seoulloCopy}</p>
      {/* 서울로의 핵심 경험(기획자의 확정 문구). 화살표는 읽는 순서를 뜻한다. */}
      <p className="brand-flow seoullo-experience">{BRAND.seoulloFlow.join(" → ")}</p>

      {draft && (
        <div className="result is-ok">
          <p className="result-title">쓰던 기록이 있어요{draftRegion ? `: ${draftRegion.name} 미션` : ""}</p>
          <div className="flow-actions">
            <button type="button" className="button-primary is-small" onClick={() => startRecord(null)}>
              이어서 하기
            </button>
            <button type="button" className="button-quiet is-small" onClick={() => removeRecord(draft.id)}>
              쓰던 기록 지우기
            </button>
          </div>
        </div>
      )}

      <section aria-labelledby="seoullo-regions" className="home-section">
        <h2 id="seoullo-regions">어느 서울이 궁금한가요?</h2>
        <p>지역을 고르면 그곳의 이야기와, 이야기를 만나는 미션이 나옵니다. 지역의 소개와 장소 정보는 누구나 볼 수 있습니다.</p>
        <ul className="region-list">
          {PUBLISHED_REGIONS.map((r) => {
            const open = stamped.includes(r.id);
            return (
              <li key={r.id}>
                <button
                  type="button"
                  className={`region-card${open ? " is-stamped" : ""}`}
                  style={r.color ? ({ "--tone": r.color } as CSSProperties) : undefined}
                  onClick={() => setView({ name: "region", id: r.id })}
                >
                  <span className="region-volume">{r.volume}</span>
                  <span className="region-name">{r.name}</span>
                  <span className="region-title">{r.title}</span>
                  {r.intro && <span className="region-intro">{r.intro.split("\n\n")[0]}</span>}
                  <span className="region-state">{open ? "스탬프를 받았어요. 이야기가 모두 열려 있습니다" : "소개 보기와 미션 확인"}</span>
                </button>
                {mode === "demo" && !open && (
                  <button type="button" className="button-quiet is-small" onClick={() => demoStamp(r.id)}>
                    시연용 {r.name} 스탬프 받기
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        {soon.length > 0 && (
          <p className="note">
            준비하고 있는 지역:{" "}
            {soon.map((r, i) => (
              <span key={r.id}>
                {i > 0 ? ", " : ""}
                <button type="button" className="link-button" onClick={() => setView({ name: "region", id: r.id })}>
                  {r.name}
                </button>
              </span>
            ))}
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
        {EXHIBITIONS.map((e) => {
          const open = isExhibitionOpen(e, stamped);
          const names = e.requiresRegionIds.map((id) => getRegion(id)?.name).join("과 ");
          return (
            <button key={e.id} type="button" className="region-card is-exhibition" onClick={() => setView({ name: "exhibition", id: e.id })}>
              <span className="region-volume">{e.label}</span>
              <span className="region-name">{e.title}</span>
              <span className="region-title">에디터 기획전. {e.lead}</span>
              <span className="region-state">{open ? "열림" : `${names} 스탬프를 모두 받으면 열립니다`}</span>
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
