"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useGame } from "@/game/core/store";
import { BRAND_GREEN, EXHIBITIONS, getRegion, isExhibitionOpen, ORIGINALS, PUBLISHED_REGIONS, regionOfPlace, TEASER_REGIONS, toneOf } from "@/features/regions/content";
import { EssayView, ExhibitionView, PlaceView, RegionView } from "@/features/regions/Magazine";
import { BRAND } from "@/lib/brand";
import { useJournal } from "@/lib/journal";
import { finishRecord, stampedRegionIds } from "./policy";
import { RecordFlow, RESUME_KEY } from "./RecordFlow";
import { StampView } from "./StampView";
import { stampDay } from "./Ticket";

/** 서울로를 여행하는 네 걸음(15차, 기획자 확정 문구). */
const HOW_TO = [
  { title: "가고 싶은 동네 선택", body: "궁금한 지역의 이야기를 살펴보세요." },
  { title: "일상에서 발견하기", body: "그 동네에 가지 않아도 돼요. 지금 걷는 길에서 미션을 수행하세요." },
  { title: "지역 스탬프 모으기", body: "발견과 기록을 완료하면 스탬프를 얻어요." },
  { title: "새로운 동네의 이야기 만나기", body: "매거진과 장소별 콘텐츠가 열립니다." },
] as const;

/** 매거진 콘텐츠의 짧은 소개(15차, 기획자 확정 문구). 콘텐츠의 이름표(id)로 찾는다. */
const MAGAZINE_INTRO: Record<string, string> = {
  "romance-under-namsan": "아침의 맛부터 낭만의 저녁까지. 남산과 후암동의 이야기를 만나보세요.",
  "namsan-today": "남산의 풍경을 담은 사진 에세이.",
};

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
  const arg = useGame((s) => s.overlayArg);
  const records = useJournal((s) => s.records);
  const stamps = useJournal((s) => s.stamps);
  const mode = useJournal((s) => s.mode);
  const beginRecord = useJournal((s) => s.beginRecord);
  const updateRecord = useJournal((s) => s.updateRecord);
  const removeRecord = useJournal((s) => s.removeRecord);
  const [view, setView] = useState<View>(() => parseArg(arg));

  const escapeSeen = useJournal((s) => s.escapeSeen);
  const setDestination = useJournal((s) => s.setDestination);
  const [dimming, setDimming] = useState(false);
  const dimTimer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (dimTimer.current) window.clearTimeout(dimTimer.current);
    },
    [],
  );

  const draft = records.find((r) => !r.done);
  const stamped = stampedRegionIds(stamps);
  const home = () => setView({ name: "home" });

  /**
   * 18차(지시 2-1, 3-1): 동네를 고른다. 고른 동네는 기기에 적어 두고(journal.destination) 튜토리얼과 미션 내내 기억한다.
   * 아직 이야기를 보지 않은 여행자가 잠긴 동네를 열어 보려 하면, 지역 콘텐츠 대신 화면이 천천히 완전히 어두워지고 프롤로그가 시작된다.
   * 이미 이야기를 본 여행자에게는 같은 프롤로그를 다시 강제하지 않고 지역 화면을 바로 연다(다시 보기는 "더 보기"에 있다).
   */
  const chooseRegion = (regionId: string, open: boolean) => {
    if (dimming) return;
    setDestination(regionId);
    if (open || escapeSeen) {
      setView({ name: "region", id: regionId });
      return;
    }
    let still = false;
    try {
      still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
      still = false;
    }
    setDimming(true);
    dimTimer.current = window.setTimeout(() => openOverlay("escape", "prologue"), still ? 60 : 1150);
  };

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

  return (
    <Cover title={BRAND.service} onBack={closeOverlay} backLabel="남산으로 돌아가기">
      {/*
        18차: 이 화면은 동네를 고르는 곳에서 시작한다. ① 어느 동네가 궁금한지 묻고 ② 지금 볼 수 있는 매거진을 보여 준다.
        여행 방법(네 걸음)은 숨은 이야기를 본 뒤에만 보인다. 처음 온 여행자에게 참여 목적과 방법을 미리 내보이지 않는다(지시 2-2).
      */}
      <h1>{BRAND.seoullo}</h1>
      <p className="page-lead seoullo-sub">{BRAND.seoulloSub}</p>
      <p className="seoullo-slogan">{BRAND.seoulloSlogan}</p>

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

      <section aria-labelledby="seoullo-regions" className="home-section is-regions">
        <h2 id="seoullo-regions">어느 동네가 궁금한가요?</h2>
        <ul className="region-tickets">
          {PUBLISHED_REGIONS.map((r) => {
            const open = stamped.includes(r.id);
            // 이 지역에서 처음 받은 스탬프(받은 날을 도장에 적는다).
            const first = open ? stamps.filter((st) => st.regionId === r.id).sort((a, b) => a.acquiredAt.localeCompare(b.acquiredAt))[0] : null;
            const { ink } = toneOf(r);
            return (
              <li key={r.id}>
                <button
                  type="button"
                  className={`region-ticket${open ? " is-stamped" : " is-locked"}`}
                  // 지역 색은 오른쪽 그루터기에 쓴다. 그 위 글자색은 지역 색에 맞춘다(하늘색 위 진녹색, 진녹색 위 아이보리).
                  style={{ ...(r.color ? { "--tone": r.color } : {}), "--stamp-ink": ink === BRAND_GREEN ? "#22382D" : ink } as CSSProperties}
                  onClick={() => chooseRegion(r.id, open)}
                >
                  <span className="region-ticket-body">
                    <span className="region-volume">{r.volume}</span>
                    <span className="region-name">{r.name}</span>
                    <span className="region-title">{r.title}</span>
                    <span className="region-state">
                      지역 이야기와 미션 보기
                      <span className="visually-hidden">{first ? `, ${r.name} 스탬프를 받았어요` : ", 아직 잠겨 있어요"}</span>
                    </span>
                  </span>
                  {/* 16차의 도장은 그대로(받은 날). 18차: 받지 않은 동네는 잠긴 입장권처럼 자물쇠를 보인다. */}
                  <span className="region-ticket-stub" aria-hidden="true">
                    {first ? (
                      <span className="stamp-mark is-card">
                        <span className="stamp-mark-name">{r.name}</span>
                        <span className="stamp-mark-day">{stampDay(first.acquiredAt)}</span>
                      </span>
                    ) : (
                      <span className="region-lock">
                        <svg viewBox="0 0 24 24" focusable="false">
                          <path d="M7.5 10.5V8a4.5 4.5 0 0 1 9 0v2.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                          <rect x="5" y="10.5" width="14" height="10" rx="2.4" fill="none" stroke="currentColor" strokeWidth="1.8" />
                          <circle cx="12" cy="15.2" r="1.3" fill="currentColor" />
                        </svg>
                        잠김
                      </span>
                    )}
                  </span>
                </button>
                {mode === "demo" && !open && (
                  <button type="button" className="button-quiet is-small" onClick={() => demoStamp(r.id)}>
                    시연용 {r.name} 스탬프 받기
                  </button>
                )}
              </li>
            );
          })}
          {/* 18차: 확장 예정 지역은 "준비 중"으로만 보인다. 누를 수 없고, 실제 콘텐츠가 있는 것처럼 보이지 않는다. */}
          {TEASER_REGIONS.map((r) => (
            <li key={r.id}>
              <div className="region-ticket is-soon">
                <span className="region-ticket-body">
                  {r.near && <span className="region-volume">{r.near}</span>}
                  <span className="region-name">{r.name}</span>
                  <span className="region-title">{r.title}</span>
                  <span className="region-state">준비 중</span>
                </span>
                <span className="region-ticket-stub" aria-hidden="true">
                  <span className="region-soon-slot" />
                </span>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {escapeSeen && (
        <section aria-labelledby="seoullo-howto" className="home-section">
          <h2 id="seoullo-howto">서울로는 이렇게 여행해요.</h2>
          <ol className="howto">
            {HOW_TO.map((step, i) => (
              <li key={step.title}>
                <span className="howto-number" aria-hidden="true">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <span className="howto-text">
                  <span className="howto-title">{step.title}</span>
                  <span className="howto-body">{step.body}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section aria-labelledby="seoullo-magazine" className="home-section">
        <h2 id="seoullo-magazine">{BRAND.seoullo} 매거진</h2>
        <p>미션을 완료하면 지역 에디터가 발견한 장소와 이야기, 특별한 콘텐츠를 만날 수 있어요.</p>
        {EXHIBITIONS.map((e) => {
          const open = isExhibitionOpen(e, stamped);
          return (
            <button key={e.id} type="button" className="region-card is-exhibition" onClick={() => setView({ name: "exhibition", id: e.id })}>
              <span className="region-name">{e.title}</span>
              <span className="region-title">{MAGAZINE_INTRO[e.id] ?? e.lead}</span>
              <span className="region-state">{open ? "열림" : "스탬프 획득 후 개방."}</span>
            </button>
          );
        })}
        {ORIGINALS.map((essay) => {
          const cover = essay.photos.find((photo) => photo.id === essay.spreads[0]?.photos?.[0]);
          return (
            <button key={essay.id} type="button" className="original-card" onClick={() => setView({ name: "essay", id: essay.id })}>
              {cover && (
                // 화보의 첫 사진. 칸에 맞춰 가운데를 보여 줄 뿐 사진 자체는 손대지 않는다.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={cover.src} alt="" width={cover.width} height={cover.height} loading="lazy" decoding="async" />
              )}
              <span className="original-text">
                <span className="region-name">{essay.title}</span>
                <span className="region-title">{MAGAZINE_INTRO[essay.id] ?? ""}</span>
                <span className="region-state">누구나 감상 가능.</span>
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
          {/* 18차: 이야기를 본 여행자에게만 "다시 보기"가 보인다(처음 온 여행자에게 숨은 이야기의 이름을 먼저 알리지 않는다). */}
          {escapeSeen && (
            <button type="button" className="button-quiet" onClick={() => openOverlay("escape")}>
              {BRAND.escape} 다시 보기
            </button>
          )}
        </div>
      </section>

      {/* 18차 3-1: 잠긴 동네를 처음 열어 보려는 순간, 화면이 자연스럽게 완전히 어두워진다. 그 뒤 프롤로그가 이어진다. */}
      {dimming && <div className="prologue-dim" aria-hidden="true" />}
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
