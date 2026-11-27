"use client";

import { useState, type FormEvent } from "react";
import { BRAND } from "@/lib/brand";
import { useJournal, type Footprint, type FootprintInput } from "@/lib/journal";
import {
  getExhibition,
  getPlace,
  getRegion,
  isExhibitionOpen,
  placesOf,
  regionOfPlace,
  type Place,
} from "./content";
import { unlockedRegionIds } from "@/features/seoullo/policy";

const PENDING = "기획자가 확인한 뒤 제공합니다.";

/** 지역별 매거진. 장소의 기본 정보는 누구에게나 보이고, 에디터의 이야기는 초대장이 있어야 열린다. */
export function RegionView({ regionId, onOpenPlace, onParticipate }: { regionId: string; onOpenPlace: (id: string) => void; onParticipate: () => void }) {
  const region = getRegion(regionId);
  const invitations = useJournal((s) => s.invitations);
  if (!region) return <p>지역을 찾을 수 없습니다.</p>;
  const unlocked = unlockedRegionIds(invitations).includes(region.id);
  const places = placesOf(region);

  if (region.status !== "published") {
    return (
      <div className="flow">
        <p className="kicker">{region.volume}</p>
        <h2>
          {region.name} <span className="tag">COMING SOON</span>
        </h2>
        <p className="lead">{region.title}</p>
        <p>아직 발행되지 않은 지역입니다. 발행 전에는 참여 기록으로 미리 열 수 없습니다.</p>
        <h3>소개할 예정인 곳</h3>
        <ul className="plain">
          {places.map((p) => (
            <li key={p.id}>{p.name}</li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div className="flow">
      <p className="kicker">{region.volume}</p>
      <h2>{region.name}</h2>
      <p className="lead">{region.title}</p>
      {!unlocked && (
        <div className="result">
          <p className="result-title">{BRAND.beforeCopy}</p>
          <p>장소의 이름과 기본 정보는 누구나 볼 수 있습니다. 에디터의 이야기와 추천 경험은 {BRAND.invitation}이 있으면 열립니다.</p>
          <button type="button" className="button-primary is-small" onClick={onParticipate}>
            {BRAND.sight} 시작하기
          </button>
        </div>
      )}
      <ul className="place-list">
        {places.map((p) => (
          <li key={p.id}>
            <button type="button" className="place-card" onClick={() => onOpenPlace(p.id)}>
              <span className="place-name">{p.name}</span>
              <span className="place-summary">{p.summary ?? "소개 글을 준비하고 있습니다."}</span>
              <span className="place-more">{unlocked ? "이야기와 발자취 보기" : "기본 정보와 발자취 보기"}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Info({ label, value, link }: { label: string; value: string | null; link?: boolean }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>
        {value ? (
          link ? (
            <a href={value} target="_blank" rel="noopener noreferrer">
              {value}
            </a>
          ) : (
            value
          )
        ) : (
          <span className="pending">{PENDING}</span>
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

/** 장소 상세. */
export function PlaceView({ placeId, onParticipate }: { placeId: string; onParticipate: () => void }) {
  const place = getPlace(placeId);
  const invitations = useJournal((s) => s.invitations);
  if (!place) return <p>장소를 찾을 수 없습니다.</p>;
  const region = regionOfPlace(place.id);
  const unlocked = !!region && unlockedRegionIds(invitations).includes(region.id);
  const hasBasics = [place.type, place.address, place.hours, place.link, place.accessibility, place.source, place.checkedAt].some((v) => !!v);

  return (
    <div className="flow">
      <p className="kicker">
        {region?.volume} {region?.name}
      </p>
      <h2>{place.name}</h2>
      {place.summary && <p className="lead">{place.summary}</p>}
      {place.image && (
        // 기획자가 제공한 이미지를 그대로 보여 준다.
        // eslint-disable-next-line @next/next/no-img-element
        <img className="place-image" src={place.image} alt={place.imageAlt ?? ""} />
      )}

      <h3>에디터의 이야기</h3>
      {unlocked ? (
        <>
          <p>{place.story ?? "에디터 원고를 준비하고 있습니다."}</p>
          <h3>추천 경험</h3>
          <p>{place.experience ?? "에디터 원고를 준비하고 있습니다."}</p>
        </>
      ) : (
        <div className="result">
          <p className="result-title">{BRAND.invitation}이 있으면 열립니다.</p>
          <button type="button" className="button-primary is-small" onClick={onParticipate}>
            {BRAND.sight} 시작하기
          </button>
        </div>
      )}

      <h3>기본 정보</h3>
      {hasBasics ? (
        <dl className="summary">
          <Info label="유형" value={place.type} />
          <Info label="주소" value={place.address} />
          <Info label="운영 시간" value={place.hours} />
          <Info label="공식 링크" value={place.link} link />
          <Info label="접근성" value={place.accessibility} />
          <Info label="정보 출처" value={place.source} />
          <Info label="확인한 날" value={place.checkedAt} />
        </dl>
      ) : (
        // 확인된 정보가 하나도 없을 때 같은 문장을 일곱 번 되풀이하지 않는다.
        <p>주소, 운영 시간, 접근성 정보는 {PENDING}</p>
      )}
      <p className="note">운영 정보는 바뀔 수 있습니다. 방문 전에 공식 안내를 확인해 주세요.</p>

      <Footprints place={place} />
    </div>
  );
}

/** 에디터 기획전: 여러 지역의 장소를 하루의 이야기로 잇는 세로형 타임라인. */
export function ExhibitionView({ exhibitionId, onOpenPlace, onParticipate }: { exhibitionId: string; onOpenPlace: (id: string) => void; onParticipate: () => void }) {
  const exhibition = getExhibition(exhibitionId);
  const invitations = useJournal((s) => s.invitations);
  if (!exhibition) return <p>기획전을 찾을 수 없습니다.</p>;
  const unlocked = unlockedRegionIds(invitations);
  const open = isExhibitionOpen(exhibition, unlocked);
  const needed = exhibition.requiresRegionIds.map((id) => getRegion(id)).filter((r) => !!r);

  return (
    <div className="flow">
      <p className="kicker">에디터 기획전</p>
      <h2>{exhibition.title}</h2>
      {!open ? (
        <div className="result">
          <p className="result-title">
            {needed.map((r) => r.name).join("과 ")}의 초대장을 모두 받으면 자동으로 열립니다.
          </p>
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
          <ol className="timeline">
            {exhibition.stops.map((stop) => {
              const place = getPlace(stop.placeId);
              return (
                <li key={stop.time}>
                  <p className="timeline-time">{stop.time}</p>
                  <div className="timeline-body">
                    <p className="timeline-theme">{stop.theme}</p>
                    {stop.image && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img className="place-image" src={stop.image} alt="" />
                    )}
                    <button type="button" className="place-card" onClick={() => onOpenPlace(stop.placeId)}>
                      <span className="place-name">{place?.name}</span>
                      <span className="place-summary">{stop.copy}</span>
                      <span className="place-more">이야기와 발자취 보기</span>
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
          <p className="note">
            표시된 시간은 에디터가 추천하는 일정입니다. 실제 운영 시간과 이동 경로를 확인한 것이 아니므로, 방문 전에 각 장소의 안내를 확인해
            주세요.
          </p>
        </>
      )}
      <p className="credit">{exhibition.credit}</p>
    </div>
  );
}
