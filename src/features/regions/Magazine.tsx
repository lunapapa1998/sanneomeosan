"use client";

import { useState, type CSSProperties, type FormEvent } from "react";
import { BRAND, shareRegionTitle } from "@/lib/brand";
import { BRAND_ASSETS } from "@/lib/brandAssets";
import { useJournal, type Footprint, type FootprintInput } from "@/lib/journal";
import {
  EDITORIAL_NOTE,
  FOOTPRINT_COPY,
  getEssay,
  getExhibition,
  getPlace,
  getRegion,
  isExhibitionOpen,
  MAGAZINE_THEME,
  photoOf,
  placesOf,
  regionOfPlace,
  toneOf,
  type EssayPhoto,
  type Place,
  type Region,
} from "./content";
import { unlockedRegionIds } from "@/features/seoullo/policy";
import { ShareButton } from "@/features/seoullo/ShareButton";

function toneStyle(region: Region | undefined): CSSProperties {
  const { tone, ink, mix } = toneOf(region);
  return { "--tone": tone, "--tone-ink": ink, "--tone-mix": mix } as CSSProperties;
}

/**
 * 장소의 사진 자리. 사진은 기획자가 사용 권한을 확인해 준 것만 쓴다.
 * 사진이 아직 없으면 지역 색의 면에 장소 이름만 올리고 "사진 준비 중"이라고 밝힌다(그림을 지어내 채우지 않는다).
 */
function Picture({ place, region, variant }: { place: Place; region: Region | undefined; variant: "hero" | "thumb" | "stop" }) {
  const photo = photoOf(place);
  if (photo) {
    return (
      <span className={`mag-figure is-${variant}`}>
        {/* 기획자가 제공한 사진을 원본의 색감과 구도 그대로 보여 준다. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="mag-photo" src={photo.src} alt={place.imageAlt ?? ""} />
        {photo.review && <span className="mag-review">내부 검토용, 공개 이용 허락 확인 전</span>}
      </span>
    );
  }
  return (
    <span className={`mag-plate is-${variant}`} style={toneStyle(region)} role="img" aria-label={`${place.name}, 사진 준비 중`}>
      <span className="mag-plate-name" aria-hidden="true">
        {variant === "thumb" ? place.name.slice(0, 1) : place.name}
      </span>
      {variant !== "thumb" && (
        <span className="mag-plate-note" aria-hidden="true">
          사진 준비 중
        </span>
      )}
    </span>
  );
}

/** 지역 한 호의 표지와 차례. 장소의 이름과 방문 정보는 누구에게나 보이고, 에디터의 글은 초대장이 있어야 열린다. */
export function RegionView({ regionId, onOpenPlace, onParticipate }: { regionId: string; onOpenPlace: (id: string) => void; onParticipate: () => void }) {
  const region = getRegion(regionId);
  const invitations = useJournal((s) => s.invitations);
  if (!region) return <p>지역을 찾을 수 없습니다.</p>;
  const unlocked = unlockedRegionIds(invitations).includes(region.id);
  const places = placesOf(region);

  if (region.status !== "published") {
    return (
      <div className="mag">
        <header className="issue is-soon">
          <p className="issue-vol">{region.volume}</p>
          <h2 className="issue-name">
            {region.name} <span className="tag">COMING SOON</span>
          </h2>
          <p className="issue-title">{region.title}</p>
        </header>
        <p>아직 발행되지 않은 지역입니다. 발행 전에는 참여 기록으로 미리 열 수 없습니다.</p>
        <h3 className="mag-label">소개할 예정인 곳</h3>
        <ul className="plain">
          {places.map((p) => (
            <li key={p.id}>{p.name}</li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div className="mag" style={toneStyle(region)}>
      <header className="issue">
        <p className="issue-vol">{region.volume}</p>
        <h2 className="issue-name">{region.name}</h2>
        <p className="issue-title">{region.title}</p>
      </header>

      {MAGAZINE_THEME && (
        <p className="mag-curation">
          <span className="mag-curation-label">{MAGAZINE_THEME.curationLabel}</span>
          <span>{MAGAZINE_THEME.curationLine}</span>
        </p>
      )}
      {region.intro && (
        <div className="issue-intro">
          {region.intro.split("\n\n").map((para) => (
            <p key={para}>{para}</p>
          ))}
        </div>
      )}

      {!unlocked && (
        <div className="mag-gate">
          <p className="mag-gate-title">{BRAND.beforeCopy}</p>
          <p>장소의 이름과 방문 정보는 누구나 볼 수 있습니다. 에디터의 소개와 추천(EDITOR’S PICK)은 {BRAND.invitation}이 있으면 열립니다.</p>
          <button type="button" className="button-primary is-small" onClick={onParticipate}>
            {BRAND.sight} 시작하기
          </button>
        </div>
      )}

      <h3 className="mag-label">이번 호의 장소</h3>
      <ol className="toc">
        {places.map((p, i) => (
          <li key={p.id}>
            <button type="button" className="toc-item" onClick={() => onOpenPlace(p.id)}>
              <Picture place={p} region={region} variant="thumb" />
              <span className="toc-text">
                <span className="toc-num">{String(i + 1).padStart(2, "0")}</span>
                <span className="toc-name">{p.name}</span>
                {p.theme && <span className="toc-theme">{p.theme}</span>}
                <span className="toc-summary">{p.summary ?? "소개 글을 준비하고 있습니다."}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>

      <Handover region={region} />
      {EDITORIAL_NOTE && <p className="note mag-editorial">{EDITORIAL_NOTE}</p>}
    </div>
  );
}

/** 서울路 건네기: 이 지역의 미리보기 링크를 다른 사람에게 건넨다. */
function Handover({ region }: { region: Region }) {
  return (
    <section className="handover" aria-labelledby={`handover-${region.id}`}>
      <h3 id={`handover-${region.id}`}>{BRAND.share}</h3>
      <p className="handover-line">
        <strong>{shareRegionTitle(region.name)}</strong>
        {BRAND.shareRegionLine}
      </p>
      <ShareButton path={`/share/${region.id}`} title={shareRegionTitle(region.name)} text={BRAND.shareRegionLine} />
      <p className="note">건네는 것은 미리보기 링크입니다. 받은 사람의 초대장은 그 사람이 서울의 길에서 직접 받습니다.</p>
    </section>
  );
}

function Fact({ label, value, link }: { label: string; value: string | null; link?: boolean }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        {!value ? (
          <span className="pending">확인 중</span>
        ) : link ? (
          <a href={value} target="_blank" rel="noopener noreferrer">
            공식 안내 열기(새 창)
          </a>
        ) : (
          value
        )}
      </dd>
    </div>
  );
}

const FIELDS: { key: keyof FootprintInput; label: string }[] = [
  { key: "culture", label: "문화 및 미식 경험" },
  { key: "guideDog", label: "안내견 동반 경험" },
  { key: "entrance", label: "출입구 및 이동환경" },
  { key: "booking", label: "예약 편의" },
  { key: "hospitality", label: "직원의 안내와 환대" },
  { key: "improve", label: "개선되었으면 하는 부분" },
  { key: "memo", label: "자유 메모" },
];

function emptyFootprint(placeId: string): FootprintInput {
  const today = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    placeId,
    visitedOn: `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`,
    culture: "",
    guideDog: "",
    entrance: "",
    booking: "",
    hospitality: "",
    improve: "",
    memo: "",
  };
}

/** 서울路의 발자취: 방문 경험과 접근성 메모. 자발적으로 남기는 개인 기록이며 초대장의 조건이 아니다. */
export function Footprints({ place }: { place: Place }) {
  const mine = useJournal((s) => s.footprints).filter((f) => f.placeId === place.id);
  const saveFootprint = useJournal((s) => s.saveFootprint);
  const removeFootprint = useJournal((s) => s.removeFootprint);
  const [editing, setEditing] = useState<{ id?: string; draft: FootprintInput } | null>(null);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    saveFootprint(editing.draft, editing.id);
    setEditing(null);
  };
  const startEdit = (f: Footprint) => {
    const { id, updatedAt, ...draft } = f;
    void updatedAt;
    setEditing({ id, draft });
  };

  return (
    <section className="footprints" aria-labelledby={`foot-${place.id}`}>
      <h3 id={`foot-${place.id}`}>{BRAND.footprint}</h3>
      <p className="lead-small">
        {BRAND.footprintLines[0]} {BRAND.footprintLines[1]}
      </p>
      <p className="note">
        다녀온 경험과 접근성에 대한 메모를 남길 수 있습니다. 쓰고 싶은 칸만 채우면 됩니다. 지금은 이 기기에만 저장되며 다른 사람에게 공개되지
        않습니다. 남기지 않아도 초대장과 매거진 이용에는 아무 영향이 없습니다.
      </p>

      {mine.length === 0 && !editing && <p>아직 남긴 발자취가 없습니다.</p>}
      <ul className="foot-list">
        {mine.map((f) => (
          <li key={f.id}>
            <p className="foot-date">{f.visitedOn} 방문</p>
            <dl className="summary">
              {FIELDS.filter((field) => f[field.key]).map((field) => (
                <div key={field.key}>
                  <dt>{field.label}</dt>
                  <dd>{f[field.key]}</dd>
                </div>
              ))}
            </dl>
            <p className="row">
              <button type="button" className="button-quiet is-small" onClick={() => startEdit(f)}>
                고치기
              </button>
              <button type="button" className="button-quiet is-small" onClick={() => removeFootprint(f.id)}>
                지우기
              </button>
            </p>
          </li>
        ))}
      </ul>

      {editing ? (
        <form className="foot-form" onSubmit={submit}>
          <label className="field">
            <span>방문 날짜</span>
            <input
              type="date"
              required
              value={editing.draft.visitedOn}
              onChange={(e) => setEditing({ ...editing, draft: { ...editing.draft, visitedOn: e.target.value } })}
            />
          </label>
          {FIELDS.map((field) => (
            <label key={field.key} className="field">
              <span>{field.label}</span>
              <textarea
                value={editing.draft[field.key]}
                maxLength={400}
                onChange={(e) => setEditing({ ...editing, draft: { ...editing.draft, [field.key]: e.target.value } })}
              />
            </label>
          ))}
          <div className="flow-actions">
            <button type="submit" className="button-primary is-small">
              발자취 저장하기
            </button>
            <button type="button" className="button-quiet is-small" onClick={() => setEditing(null)}>
              그만두기
            </button>
          </div>
        </form>
      ) : (
        <button type="button" className="button-quiet is-small" onClick={() => setEditing({ draft: emptyFootprint(place.id) })}>
          발자취 남기기
        </button>
      )}
    </section>
  );
}

/** 장소 상세: 대표 사진, 에디터 소개, 추천 경험, 방문 정보, 접근성 정보, 발자취, 건네기. */
export function PlaceView({ placeId, onParticipate }: { placeId: string; onParticipate: () => void }) {
  const place = getPlace(placeId);
  const invitations = useJournal((s) => s.invitations);
  if (!place) return <p>장소를 찾을 수 없습니다.</p>;
  const region = regionOfPlace(place.id);
  const unlocked = !!region && unlockedRegionIds(invitations).includes(region.id);

  return (
    <article className="mag" style={toneStyle(region)}>
      {/* 사진이 있으면 사진 아래에 제목을, 아직 없으면 지역 색의 면 위에 제목을 올려 표지로 삼는다. */}
      {photoOf(place) && <Picture place={place} region={region} variant="hero" />}
      <header className={photoOf(place) ? "place-head" : "place-head is-cover"}>
        {!photoOf(place) && <p className="place-head-note">사진 준비 중</p>}
        <p className="mag-kicker">
          {region?.volume} {region?.name}
          {place.type ? `, ${place.type}` : ""}
        </p>
        <h2 className="place-title">{place.name}</h2>
        {place.theme && <p className="place-theme">{place.theme}</p>}
        <p className="standfirst">{place.summary ?? "소개 글을 준비하고 있습니다."}</p>
      </header>

      <section className="mag-section">
        <h3>에디터 소개</h3>
        {unlocked ? (
          <>
            {place.themeText && <p className="theme-lead">{place.themeText}</p>}
            {(place.story ?? "에디터 원고를 준비하고 있습니다.").split("\n\n").map((para) => (
              <p key={para}>{para}</p>
            ))}
            {place.editorNote && (
              <aside className="editor-note">
                <p className="editor-note-label">LOCAL EDITOR’S NOTE</p>
                <p>{place.editorNote}</p>
              </aside>
            )}
          </>
        ) : (
          <div className="mag-gate">
            <p className="mag-gate-title">{BRAND.invitation}이 있으면 열립니다.</p>
            <p>에디터의 소개와 추천(EDITOR’S PICK)은 서울의 길에서 직접 발견한 것을 기록하고 받는 초대장으로 열립니다.</p>
            <button type="button" className="button-primary is-small" onClick={onParticipate}>
              {BRAND.sight} 시작하기
            </button>
          </div>
        )}
      </section>

      {unlocked && (
        <section className="mag-section">
          <h3>EDITOR’S PICK</h3>
          <p>{place.experience ?? "에디터 원고를 준비하고 있습니다."}</p>
        </section>
      )}

      <section className="mag-section">
        <h3>방문 정보</h3>
        <dl className="facts">
          <Fact label="주소" value={place.address} />
          <Fact label="운영 시간" value={place.hours} />
          {place.phone && <Fact label="전화" value={place.phone} />}
        </dl>
        {place.hoursNote && <p className="note">{place.hoursNote}</p>}
        <p className="note">
          {place.checkedAt ? `${place.checkedAt}에 공개 자료로 확인한 정보입니다. ` : "직접 확인한 정보만 싣습니다. 확인 중인 항목은 비워 둡니다. "}
          운영 정보는 바뀔 수 있습니다. 방문 전에 확인해 주세요.
        </p>
        {place.sources && place.sources.length > 0 && (
          <ul className="sources">
            {place.sources.map((src) => (
              <li key={src.url}>
                <a href={src.url} target="_blank" rel="noopener noreferrer">
                  {src.label}(새 창)
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mag-section">
        <h3>접근성 정보</h3>
        {place.accessibilityStatus === "unverified" && <p className="tag is-plain">직접 확인하지 않은 정보</p>}
        {place.accessibility ? <p>{place.accessibility}</p> : <p className="pending">확인 중입니다. 출입구, 이동 환경, 안내견 동반처럼 직접 확인한 내용만 싣습니다.</p>}
        {FOOTPRINT_COPY && <p className="note">{FOOTPRINT_COPY.accessibilityNote}</p>}
      </section>

      <Footprints place={place} />

      {region && <Handover region={region} />}
    </article>
  );
}

/** 에디터 기획전: 여러 지역의 장소를 하루의 여정으로 잇는 시간순 여행 저널. 장소의 내용은 장소 데이터를 그대로 쓴다. */
export function ExhibitionView({ exhibitionId, onOpenPlace, onParticipate }: { exhibitionId: string; onOpenPlace: (id: string) => void; onParticipate: () => void }) {
  const exhibition = getExhibition(exhibitionId);
  const invitations = useJournal((s) => s.invitations);
  if (!exhibition) return <p>기획전을 찾을 수 없습니다.</p>;
  const unlocked = unlockedRegionIds(invitations);
  const open = isExhibitionOpen(exhibition, unlocked);
  const needed = exhibition.requiresRegionIds.map((id) => getRegion(id)).filter((r) => !!r);

  return (
    <article className="mag">
      <p className="journey-label">{exhibition.label}</p>
      <h2 className="journey-title">{exhibition.title}</h2>
      <p className="standfirst">{exhibition.lead}</p>
      {open && exhibition.intro && (
        <div className="issue-intro">
          {exhibition.intro.split("\n\n").map((para) => (
            <p key={para}>{para}</p>
          ))}
        </div>
      )}

      {!open ? (
        <div className="mag-gate">
          <p className="mag-gate-title">{needed.map((r) => r.name).join("과 ")}의 초대장을 모두 받으면 자동으로 열립니다.</p>
          <ul className="plain">
            {needed.map((r) => (
              <li key={r.id}>
                {r.name}: {unlocked.includes(r.id) ? "초대장 있음" : "초대장 없음"}
              </li>
            ))}
          </ul>
          <p>이 기획전을 위한 별도의 참여는 필요하지 않습니다.</p>
          <button type="button" className="button-primary is-small" onClick={onParticipate}>
            {BRAND.sight} 시작하기
          </button>
        </div>
      ) : (
        <>
          <ol className="journal">
            {exhibition.stops.map((stop) => {
              const place = getPlace(stop.placeId);
              if (!place) return null;
              const region = regionOfPlace(place.id);
              return (
                <li key={stop.time} style={toneStyle(region)}>
                  <p className="journal-time">{stop.time}</p>
                  <p className="journal-theme">{stop.theme}</p>
                  <button type="button" className="journal-stop" onClick={() => onOpenPlace(place.id)}>
                    <Picture place={stop.image ? { ...place, image: stop.image } : place} region={region} variant="stop" />
                    {/* 사진이 없을 때는 색 면 위의 이름이 제목 노릇을 하므로 이름을 한 번 더 쓰지 않는다. */}
                    {(stop.image || place.image) && <span className="journal-name">{place.name}</span>}
                    <span className="journal-summary">{stop.line ?? place.summary}</span>
                    <span className="journal-more">{region?.name}, 장소 이야기 보기</span>
                  </button>
                </li>
              );
            })}
          </ol>
          <p className="journey-closing">{exhibition.closing}</p>
          <ShareButton path="/share/journey" title={exhibition.closing} text={`${exhibition.label} ${exhibition.title}. ${exhibition.lead}`} />
          <p className="note">{exhibition.scheduleNote ?? "표시된 시간은 에디터가 추천하는 여행 일정이며, 실제 영업시간을 뜻하지 않습니다. 방문 전에 각 장소의 안내를 확인해 주세요."}</p>
        </>
      )}

      <p className="credit">
        {BRAND_ASSETS.teamLogo && (
          // 확정 로고 원본을 그대로 보여 준다.
          // eslint-disable-next-line @next/next/no-img-element
          <img className="brand-logo" src={BRAND_ASSETS.teamLogo} alt="" />
        )}
        {exhibition.credit}
      </p>
    </article>
  );
}

function EssayFigure({ photo, eager }: { photo: EssayPhoto; eager?: boolean }) {
  return (
    <figure className="essay-figure">
      {/* 에디터가 직접 찍은 사진을 원본의 구도와 색감 그대로 보여 준다(자르거나 보정하지 않는다). */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photo.src} alt={photo.alt} width={photo.width} height={photo.height} loading={eager ? "eager" : "lazy"} decoding="async" />
      <figcaption>{photo.caption}</figcaption>
    </figure>
  );
}

/**
 * 서울路 오리지널 화보. 사진과 여백, 글자만으로 엮는다.
 * 누구나 볼 수 있고, 초대장이나 참여를 요구하지 않는다. 사진은 정적 자산이라 서버와 무관하다.
 */
export function EssayView({ essayId }: { essayId: string }) {
  const essay = getEssay(essayId);
  if (!essay) return <p>화보를 찾을 수 없습니다.</p>;
  const photo = (id: string) => essay.photos.find((p) => p.id === id);

  return (
    <article className="mag essay">
      <header className="essay-head">
        <p className="essay-label">
          <span>{essay.label}</span>
          <span>{essay.number}</span>
        </p>
        <h2 className="essay-title">{essay.title}</h2>
        <p className="essay-kicker">{essay.kicker}</p>
      </header>

      {essay.spreads.map((spread, index) => {
        if (spread.text) {
          return (
            <p key={index} className={spread.closing ? "essay-text is-closing" : "essay-text"}>
              {spread.text.split("\n").map((line) => (
                <span key={line}>{line}</span>
              ))}
            </p>
          );
        }
        const photos = (spread.photos ?? []).map(photo).filter((p): p is EssayPhoto => !!p);
        if (photos.length === 0) return null;
        return (
          <div key={index} className={`essay-spread is-${spread.layout ?? "wide"}`}>
            {photos.map((p) => (
              <EssayFigure key={p.id} photo={p} eager={index === 0} />
            ))}
          </div>
        );
      })}

      <footer className="essay-foot">
        <p className="essay-credit">사진과 글 {essay.credit}</p>
        <p className="note">
          {essay.credit}가 남산 곁에서 직접 담은 사진입니다. 찍은 날짜는 적지 않았고, 지금 이 순간의 모습을 뜻하지 않습니다. 여행자들이 건넨 사진(사진 우체통,
          숲의 발견)과는 다른, {BRAND.seoullo}가 싣는 화보입니다.
        </p>
      </footer>
    </article>
  );
}
