"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { useGame } from "@/game/core/store";
import { BRAND_GREEN, getRegion, ORIGINALS, PUBLISHED_REGIONS, regionOfPlace, TEASER_REGIONS, toneOf } from "@/features/regions/content";
import { EssayView, ExhibitionView, PlaceView, RegionView } from "@/features/regions/Magazine";
import { STORY_REPLAY } from "@/features/escape/labels";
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

/**
 * 매거진 콘텐츠의 짧은 소개(15차, 기획자 확정 문구). 콘텐츠의 이름표(id)로 찾는다.
 * 18차 후속(18h 3): 지역 고르기의 독립 "서울로 매거진" 항목을 내렸다. 매거진은 지역 → 장소를 탐험하다 만나는 구조로만 둔다.
 * 화보의 소개는 지역 페이지 안의 화보 카드(C98)에서 그대로 쓰고, 기획전의 소개는 지금 화면에 쓰지 않지만 확정 문구라 남긴다.
 */
export const MAGAZINE_INTRO: Record<string, string> = {
  "romance-under-namsan": "아침의 맛부터 낭만의 저녁까지. 남산과 후암동의 이야기를 만나보세요.",
  "namsan-today": "남산의 풍경을 담은 사진 에세이.",
};

/**
 * 18차 후속(C98, 기획자 지시 "장소 기반 콘텐츠 접근 원칙을 유지"): 화보가 들어가는 지역.
 * "남산의 오늘"(서울의 오늘을 마주하는 곳, 남산)은 남산 지역 페이지의 장소 차례 뒤에서 연다. 원고와 사진은 그대로다.
 */
const ESSAY_REGION: Record<string, string> = { "namsan-today": "namsan" };

/** 지역 페이지 안의 화보 카드(C98). 예전 "서울로 매거진" 항목의 화보 카드와 같은 모양과 문구를 쓴다. */
function RegionEssays({ regionId, onOpen }: { regionId: string; onOpen: (id: string) => void }) {
  const essays = ORIGINALS.filter((essay) => ESSAY_REGION[essay.id] === regionId);
  if (essays.length === 0) return null;
  return (
    <section aria-label={essays[0].label} className="region-essays">
      <h3 className="mag-label">{essays[0].label}</h3>
      {essays.map((essay) => {
        const cover = essay.photos.find((photo) => photo.id === essay.spreads[0]?.photos?.[0]);
        return (
          <button key={essay.id} type="button" className="original-card" onClick={() => onOpen(essay.id)}>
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
  );
}

type View =
  | { name: "home" }
  | { name: "record"; id: string }
  | { name: "stamp"; id: string }
  | { name: "region"; id: string }
  | { name: "place"; id: string; from?: View }
  | { name: "exhibition"; id: string }
  | { name: "essay"; id: string; from?: View };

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

function prefersStill(): boolean {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/**
 * 18차 후속(18h 2): 동네 입장권을 가로 한 줄에 놓는 캐러셀. 동네를 전부 늘어놓지 않는다.
 * - PC: 제목 옆의 왼쪽·오른쪽 화살표 버튼으로 한 장씩 부드럽게 옮긴다. 키보드의 왼쪽·오른쪽 화살표도 같다.
 * - 휴대전화: 손가락으로 밀어 넘기고, 다음 입장권이 조금 보이며, 한 장씩 자연스럽게 멈춘다(CSS scroll-snap).
 * - 아래의 점은 지금 위치다. 화면 읽기 프로그램에는 "몇 곳 가운데 몇 번째"로 알린다.
 * - 지역이 늘어나도 목록에 한 장이 더 붙을 뿐 레이아웃을 고칠 필요가 없다(점의 수도 저절로 늘어난다).
 * - 움직임 감소 설정이면 미끄러지지 않고 바로 옮긴다.
 * 스크롤 위치는 매 프레임 React 상태에 넣지 않고, 지금 보이는 입장권의 번호가 바뀔 때만 바꾼다.
 */
function RegionCarousel({ headingId, heading, children }: { headingId: string; heading: string; children: ReactNode }) {
  const track = useRef<HTMLUListElement>(null);
  const [pos, setPos] = useState({ index: 0, count: 0, start: true, end: true, cut: false });
  const frame = useRef(0);

  const measure = useCallback(() => {
    const el = track.current;
    if (!el) return;
    const items = Array.from(el.children) as HTMLElement[];
    if (items.length === 0) return;
    const origin = items[0].offsetLeft;
    const left = el.scrollLeft;
    const max = el.scrollWidth - el.clientWidth;
    const start = left <= 2;
    const end = left >= max - 2;
    // 오른쪽 끝에 닿으면 마지막 동네를, 그 밖에는 왼쪽 가장자리에 가장 가까운 동네를 지금 위치로 본다.
    let index = 0;
    let best = Infinity;
    items.forEach((item, i) => {
      const gap = Math.abs(item.offsetLeft - origin - left);
      if (gap < best) {
        best = gap;
        index = i;
      }
    });
    if (end && max > 2) index = items.length - 1;
    // 왼쪽 가장자리에 반쯤 잘린 입장권이 있는지(오른쪽 끝까지 밀었을 때 생긴다). 있으면 그 가장자리를 살짝 흐린다.
    const cut = items.some((item) => {
      const x = item.offsetLeft - origin;
      return x < left - 2 && x + item.offsetWidth > left + 2;
    });
    setPos((p) =>
      p.index === index && p.count === items.length && p.start === start && p.end === end && p.cut === cut ? p : { index, count: items.length, start, end, cut },
    );
  }, []);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    measure();
    const onScroll = () => {
      cancelAnimationFrame(frame.current);
      frame.current = requestAnimationFrame(measure);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    const observer = new ResizeObserver(() => measure());
    observer.observe(el);
    return () => {
      cancelAnimationFrame(frame.current);
      el.removeEventListener("scroll", onScroll);
      observer.disconnect();
    };
  }, [measure]);

  /** i번째 입장권이 왼쪽 가장자리에 오도록 옮긴다. 옮겨 간 입장권이 누를 수 있는 것이면 초점도 함께 옮긴다(키보드). */
  const go = (i: number, moveFocus: boolean) => {
    const el = track.current;
    if (!el) return;
    const items = Array.from(el.children) as HTMLElement[];
    const target = items[Math.max(0, Math.min(items.length - 1, i))];
    if (!target) return;
    el.scrollTo({ left: target.offsetLeft - items[0].offsetLeft, behavior: prefersStill() ? "auto" : "smooth" });
    if (moveFocus) target.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.code !== "ArrowRight" && e.code !== "ArrowLeft") return;
    e.preventDefault();
    // 입장권 위에서 누르면 초점도 따라가고, 화살표 버튼 위에서 누르면 초점은 버튼에 남는다.
    const onCard = e.target instanceof HTMLElement && !!e.target.closest(".region-tickets");
    go(pos.index + (e.code === "ArrowRight" ? 1 : -1), onCard);
  };

  const scrollable = !(pos.start && pos.end);

  return (
    <div className={`region-carousel${scrollable && !pos.end ? " has-after" : ""}${scrollable && pos.cut ? " has-before" : ""}`} onKeyDown={onKeyDown}>
      <div className="region-head">
        <h2 id={headingId}>{heading}</h2>
        {scrollable && (
          <div className="region-nav">
            {/* 끝에서도 버튼이 사라지지 않게(초점을 잃지 않게) disabled 대신 aria-disabled 를 쓴다. */}
            <button type="button" className="region-arrow" aria-label="이전 동네 보기" aria-disabled={pos.start} onClick={() => !pos.start && go(pos.index - 1, false)}>
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d="M14.5 6 8.5 12l6 6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
            <button type="button" className="region-arrow" aria-label="다음 동네 보기" aria-disabled={pos.end} onClick={() => !pos.end && go(pos.index + 1, false)}>
              <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path d="M9.5 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
        )}
      </div>
      <ul ref={track} className="region-tickets">
        {children}
      </ul>
      {scrollable && pos.count > 1 && (
        <>
          <div className="region-dots" aria-hidden="true">
            {Array.from({ length: pos.count }, (_, i) => (
              <span key={i} className={i === pos.index ? "is-on" : undefined} />
            ))}
          </div>
          <p className="visually-hidden" aria-live="polite">
            {pos.count}곳 가운데 {pos.index + 1}번째
          </p>
        </>
      )}
    </div>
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
        <RegionView
          regionId={view.id}
          onOpenPlace={(id) => setView({ name: "place", id, from: view })}
          onParticipate={startRecord}
          related={<RegionEssays regionId={view.id} onOpen={(id) => setView({ name: "essay", id, from: view })} />}
        />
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
    const fromRegion = view.from?.name === "region" ? getRegion(view.from.id) : undefined;
    return (
      <Cover
        title={`${BRAND.seoullo} 매거진`}
        onBack={view.from ? () => setView(view.from as View) : home}
        backLabel={fromRegion ? `${fromRegion.name} 매거진으로` : `${BRAND.seoullo} 처음으로`}
      >
        <EssayView essayId={view.id} />
      </Cover>
    );
  }

  const draftRegion = getRegion(draft?.regionId);

  return (
    <Cover title={BRAND.service} onBack={closeOverlay} backLabel="남산으로 돌아가기">
      {/*
        18차: 이 화면은 동네를 고르는 곳에서 시작한다. 어느 동네가 궁금한지 묻는다.
        18차 후속(18h 2·3): 동네 입장권은 작고 차분하게, 가로 캐러셀 한 줄에 놓는다. 독립 "서울로 매거진" 항목은 내렸다
        (매거진은 지역 → 장소를 탐험하다 만나는 구조로만 둔다. 원고와 데이터, 매거진 화면은 그대로다).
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
        <RegionCarousel headingId="seoullo-regions" heading="어느 동네가 궁금한가요?">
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
        </RegionCarousel>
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

      {/*
        18차 후속(18h 3): 여기 있던 독립 "서울로 매거진" 항목(기획전 카드와 화보 카드)을 내렸다.
        매거진은 지역 → 장소를 탐험하다 만난다. 기획전은 스탬프를 받은 뒤 "나의 여정"에서 들어가고, 지역·장소·기획전·화보 화면과 원고는 그대로다
        (점검용 주소 ?open=seoullo:exhibition:… / essay:… 도 그대로 열린다).
      */}

      <section aria-labelledby="seoullo-more" className="home-section">
        <h2 id="seoullo-more">더 보기</h2>
        <div className="flow-actions">
          <button type="button" className="button-quiet" onClick={() => openOverlay("journey")}>
            {BRAND.journey}
          </button>
          {/*
            18차: 이야기를 본 여행자에게만 "다시 보기"가 보인다(처음 온 여행자에게 숨은 이야기를 먼저 알리지 않는다).
            18차 후속(18h 5): 예전 이름(남산탈출기)을 쓰지 않는다. 누르면 새 프롤로그부터 다시 본다.
          */}
          {escapeSeen && (
            <button type="button" className="button-quiet" onClick={() => openOverlay("escape")}>
              {STORY_REPLAY}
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
