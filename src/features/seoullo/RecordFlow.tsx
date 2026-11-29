"use client";

import { useState } from "react";
import { getRegion } from "@/features/regions/content";
import { BRAND, walkInfo, WALKS } from "@/lib/brand";
import { describeLocation, locate, placeLabel } from "@/lib/geo";
import { LIMITS, useJournal, type ReportState, type SeoulloRecord } from "@/lib/journal";
import { CHANNELS, CHANNELS_CHECKED_AT, SAFETY_RULES } from "./channels";
import { PhotoInput } from "./PhotoInput";
import { finishRecord, hasEvidence, hasNote } from "./policy";

/** 외부 신고 채널에 다녀온 뒤 같은 화면으로 돌아오기 위한 표시. */
export const RESUME_KEY = "sanneomeosan:v1:resume";
const PLACE_MAX = 40;

function formatWhen(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const REPORT_LABELS: Record<ReportState, string> = {
  reported: "직접 신고했다고 확인함",
  "not-needed": "신고가 필요하지 않음",
  skipped: "신고를 진행하지 않음",
  pending: "신고를 진행하지 않음",
};

export function reportLabel(state: ReportState): string {
  return REPORT_LABELS[state];
}

/** 공식 채널에 붙여 넣을 수 있도록 관찰한 내용을 정리한 글. */
export function reportText(record: SeoulloRecord): string {
  const walk = walkInfo(record.walk);
  const place = placeLabel(record.location);
  const lines = [
    "보행 불편 신고",
    `- 유형: ${walk ? `${walk.name} (${walk.description})` : "미정"}`,
    `- 발견 일시: ${formatWhen(record.createdAt)}`,
    `- 위치: ${place ? `${place} (정확한 위치는 신고 화면에서 직접 지정)` : "신고 화면에서 직접 지정"}`,
    `- 내용: ${record.note.trim() || "(내용 없음)"}`,
  ];
  if (record.altText.trim()) lines.push(`- 현장 모습: ${record.altText.trim()}`);
  return lines.join("\n");
}

/**
 * 서울로 미션: 내가 다니는 길에서 발견한 것을 기록하고, 필요하면 공식 채널에 직접 알린다.
 * 고른 지역에 갈 필요가 없다. 위치와 신고는 남기고 싶을 때만 남긴다.
 * 한 단계를 지날 때마다 이 기기에 저장되므로, 외부 앱에 다녀오거나 창을 닫아도 이어서 할 수 있다.
 * 기록을 마치면 미션을 시작할 때 고른 지역의 스탬프가 그 자리에서 찍힌다.
 */
export function RecordFlow({ recordId, onExit, onFinished }: { recordId: string; onExit: () => void; onFinished: (id: string) => void }) {
  const record = useJournal((s) => s.records.find((r) => r.id === recordId));
  const stamps = useJournal((s) => s.stamps);
  const updateRecord = useJournal((s) => s.updateRecord);
  const [locating, setLocating] = useState(false);
  const [copied, setCopied] = useState("");

  if (!record) {
    return (
      <div className="flow">
        <p>기록을 찾을 수 없습니다.</p>
        <button type="button" className="button-quiet" onClick={onExit}>
          돌아가기
        </button>
      </div>
    );
  }

  const patch = (p: Partial<SeoulloRecord>) => updateRecord(record.id, p);
  const step = record.step;
  const walk = walkInfo(record.walk);
  const region = getRegion(record.regionId);
  const stamped = !!region && stamps.some((s) => s.regionId === region.id);
  // 잘 만들어진 길은 신고할 일이 없으므로 신고 단계를 건너뛴다.
  const stepNames = walk && !walk.reportable ? ["발견 고르기", "기록하기", "발견한 곳", "마무리"] : ["발견 고르기", "기록하기", "발견한 곳", "신고", "마무리"];
  const shown = walk && !walk.reportable && step === 4 ? 3 : step;
  const go = (next: number) => {
    patch({ step: next });
    window.scrollTo?.(0, 0);
    // 창으로 뜬 화면에서는 창 안쪽이, 한 화면을 다 쓸 때는 바깥이 스크롤된다.
    document.querySelector(".page.is-cover .page-inner")?.scrollTo?.(0, 0);
    document.querySelector(".page.is-cover")?.scrollTo?.(0, 0);
  };

  const place = describeLocation(record.location);

  const checkLocation = async () => {
    setLocating(true);
    const location = await locate();
    // 직접 적어 둔 곳은 위치를 확인해도 지우지 않는다.
    patch({ location: { ...location, label: record.location.label } });
    setLocating(false);
  };

  const copyReport = async () => {
    const text = reportText(record);
    try {
      await navigator.clipboard.writeText(text);
      setCopied("신고 내용을 복사했습니다. 신고 화면에 붙여 넣으세요.");
    } catch {
      setCopied("자동으로 복사하지 못했습니다. 아래 글을 길게 눌러 직접 복사해 주세요.");
    }
  };

  const markLeaving = () => {
    try {
      window.localStorage.setItem(RESUME_KEY, record.id);
    } catch {
      // 저장하지 못해도 기록 자체는 이미 저장되어 있다.
    }
  };

  const [main, ...others] = CHANNELS;

  return (
    <div className="flow">
      {region ? (
        <p className="mission-for">
          <span className="mission-for-vol">{region.volume}</span>
          <span>
            {region.name}의 이야기를 만나는 미션{stamped ? " (스탬프는 이미 받았어요. 이번 발견은 기록으로 남습니다)" : ""}
          </span>
        </p>
      ) : (
        <p className="notice" role="note">
          지역을 고르지 않고 시작한 기록입니다. 마치면 기록으로 남고, 스탬프는 찍히지 않습니다. 스탬프를 받으려면 {BRAND.seoullo} 처음 화면에서 지역을 고른 뒤 이어서 해 주세요.
        </p>
      )}

      <ol className="steps" aria-label="진행 단계">
        {stepNames.map((name, i) => (
          <li key={name} aria-current={i === shown ? "step" : undefined} className={i < shown ? "is-done" : ""}>
            {name}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <section aria-labelledby="step-walk">
          <h2 id="step-walk">어떤 길을 발견했나요?</h2>
          <p>
            {region ? `${region.name}에 가지 않아도 됩니다. ` : ""}집 앞, 출퇴근길, 산책길처럼 내가 다니는 길에서 직접 본 것을 하나 골라 주세요. 잘 만들어진 길을
            발견하는 것도 참여입니다.
          </p>
          <div className="walk-list" role="radiogroup" aria-label="발견 유형">
            {WALKS.map((w) => (
              <label key={w.id} className={`walk-card${record.walk === w.id ? " is-on" : ""}`}>
                <input type="radio" name="walk" checked={record.walk === w.id} onChange={() => patch({ walk: w.id })} />
                <span className="walk-number">{w.number}</span>
                <span className="walk-name">{w.name}</span>
                <span className="walk-desc">{w.description}</span>
              </label>
            ))}
          </div>
          <details className="fold">
            <summary>안전하게 참여하는 약속</summary>
            <ul className="rules">
              {SAFETY_RULES.map((rule) => (
                <li key={rule}>{rule}</li>
              ))}
            </ul>
          </details>
          <div className="flow-actions">
            <button type="button" className="button-primary" disabled={!record.walk} onClick={() => go(1)}>
              이 길 기록하기
            </button>
            <button type="button" className="button-quiet" onClick={onExit}>
              나중에 하기
            </button>
          </div>
        </section>
      )}

      {step === 1 && (
        <section aria-labelledby="step-sight">
          <h2 id="step-sight">무엇을 보았나요?</h2>
          <p>
            {walk?.number} {walk?.name}. 발견한 시각은 <strong>{formatWhen(record.createdAt)}</strong> 입니다.
          </p>
          <PhotoInput
            recordId={record.id}
            hasPhoto={record.hasPhoto}
            altText={record.altText}
            onPhoto={(hasPhoto) => patch({ hasPhoto })}
            onAltText={(altText) => patch({ altText })}
          />
          <label className="field">
            <span>발견한 내용</span>
            <textarea
              value={record.note}
              maxLength={LIMITS.note}
              placeholder="예: 지하철역 2번 출구 앞, 점자블록이 끊긴 자리에 킥보드가 놓여 있어 돌아가야 했다"
              onChange={(e) => patch({ note: e.target.value })}
            />
          </label>
          {!hasEvidence(record) && <p className="note">사진을 남기거나, 현장의 모습을 10자 이상 글로 적으면 다음으로 갈 수 있습니다.</p>}
          <div className="flow-actions">
            <button type="button" className="button-primary" disabled={!hasEvidence(record) || !hasNote(record)} onClick={() => go(2)}>
              다음: 발견한 곳
            </button>
            <button type="button" className="button-quiet" onClick={() => go(0)}>
              이전
            </button>
          </div>
        </section>
      )}

      {step === 2 && (
        <section aria-labelledby="step-place">
          <h2 id="step-place">어디에서 발견했나요?</h2>
          <p>남기고 싶을 때만 남기면 됩니다. 서울이 아니어도, 적지 않아도 미션에는 영향이 없습니다.</p>
          <label className="field">
            <span>발견한 곳을 글로 적기 (동네 이름 정도)</span>
            <input
              type="text"
              value={record.location.label ?? ""}
              maxLength={PLACE_MAX}
              placeholder="예: 수원 행궁동, 집 앞 버스 정류장"
              onChange={(e) => patch({ location: { ...record.location, label: e.target.value } })}
            />
          </label>
          <button type="button" className="button-quiet" onClick={checkLocation} disabled={locating}>
            {locating ? "위치 확인하는 중" : record.location.status === "none" ? "현재 위치로 적기" : "현재 위치 다시 확인하기"}
          </button>
          {record.location.status !== "none" && (
            <div className={`result${place.ok ? " is-ok" : ""}`} role="status" aria-live="polite">
              <p className="result-title">{place.title}</p>
              <p>{place.body}</p>
            </div>
          )}
          <p className="note">
            위치는 버튼을 누를 때 한 번만, 이 기기 안에서 확인합니다. 저장하는 것은 대략의 위치(약 100m 단위)와 서울일 때의 자치구 이름뿐이고, 어디로도 보내지 않습니다.
          </p>
          <div className="flow-actions">
            <button type="button" className="button-primary" onClick={() => go(walk?.reportable ? 3 : 4)}>
              다음: {walk?.reportable ? "신고" : "마무리"}
            </button>
            <button type="button" className="button-quiet" onClick={() => go(1)}>
              이전
            </button>
          </div>
        </section>
      )}

      {step === 3 && (
        <section aria-labelledby="step-report">
          <h2 id="step-report">알리고 싶다면, 공식 채널에 직접</h2>
          <p>신고는 하지 않아도 됩니다. 산넘어산은 신고를 대신 접수하지 않고, 접수되었는지 확인할 수도 없습니다.</p>
          <div className="report-box">
            <h3>신고 내용 정리</h3>
            <pre className="report-text">{reportText(record)}</pre>
            <button type="button" className="button-quiet is-small" onClick={copyReport}>
              신고 내용 복사하기
            </button>
            <p className="note" role="status" aria-live="polite">
              {copied}
            </p>
          </div>
          <ul className="channels">
            <li key={main.id}>
              <h3>{main.name}</h3>
              <p>{main.what}</p>
              <p className="row">
                {main.links.map((l) => (
                  <a key={l.href} className="button-primary is-small" href={l.href} target="_blank" rel="noopener noreferrer" onClick={markLeaving}>
                    {l.label}
                  </a>
                ))}
              </p>
              <details className="fold">
                <summary>이용 방법과 출처</summary>
                <ul className="plain">
                  {main.how.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
                <p className="note">
                  출처:{" "}
                  {main.source.map((l) => (
                    <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer">
                      {l.label}
                    </a>
                  ))}{" "}
                  ({CHANNELS_CHECKED_AT} 확인)
                </p>
              </details>
            </li>
          </ul>
          <details className="fold">
            <summary>다른 공식 채널 (앱, 전화, 문자)</summary>
            <ul className="channels">
              {others.map((c) => (
                <li key={c.id}>
                  <h3>{c.name}</h3>
                  <p>{c.what}</p>
                  <ul className="plain">
                    {c.how.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                  <p className="row">
                    {c.links.map((l) => (
                      <a key={l.href} className="button-quiet is-small" href={l.href} target="_blank" rel="noopener noreferrer" onClick={markLeaving}>
                        {l.label}
                      </a>
                    ))}
                  </p>
                  <p className="note">
                    출처:{" "}
                    {c.source.map((l) => (
                      <a key={l.href} href={l.href} target="_blank" rel="noopener noreferrer">
                        {l.label}
                      </a>
                    ))}{" "}
                    ({CHANNELS_CHECKED_AT} 확인)
                  </p>
                </li>
              ))}
            </ul>
          </details>
          <p className="note">다른 앱으로 이동해도 쓰던 기록은 이 기기에 남아 있습니다. 채널을 연 것만으로는 신고한 것으로 적지 않습니다.</p>
          <fieldset className="choices">
            <legend>신고는 어떻게 했나요? (스스로 표시)</legend>
            {(["reported", "not-needed", "skipped"] as ReportState[]).map((value) => (
              <label key={value}>
                <input
                  type="radio"
                  name="report"
                  checked={record.report === value || (value === "skipped" && record.report === "pending")}
                  onChange={() => patch({ report: value })}
                />{" "}
                {REPORT_LABELS[value]}
              </label>
            ))}
          </fieldset>
          <div className="flow-actions">
            <button type="button" className="button-primary" onClick={() => go(4)}>
              다음: 마무리
            </button>
            <button type="button" className="button-quiet" onClick={() => go(2)}>
              이전
            </button>
          </div>
        </section>
      )}

      {step === 4 && (
        <section aria-labelledby="step-done">
          <h2 id="step-done">기록을 마무리합니다</h2>
          <dl className="summary">
            <div>
              <dt>발견 유형</dt>
              <dd>
                {walk?.number} {walk?.name}
              </dd>
            </div>
            <div>
              <dt>발견 시각</dt>
              <dd>{formatWhen(record.createdAt)}</dd>
            </div>
            <div>
              <dt>발견한 곳</dt>
              <dd>{placeLabel(record.location) || "적지 않음"}</dd>
            </div>
            <div>
              <dt>현장 기록</dt>
              <dd>{record.hasPhoto ? "사진 있음" : "글로 남김"}</dd>
            </div>
            <div>
              <dt>내용</dt>
              <dd>{record.note}</dd>
            </div>
            {walk?.reportable && (
              <div>
                <dt>신고</dt>
                <dd>{REPORT_LABELS[record.report]} (스스로 표시)</dd>
              </div>
            )}
          </dl>
          <label className="check">
            <input type="checkbox" checked={record.confirmed} onChange={(e) => patch({ confirmed: e.target.checked })} /> 제가 직접 보고 적은 내용입니다.
          </label>
          <div className="flow-actions">
            <button
              type="button"
              className="button-primary"
              disabled={!record.confirmed}
              onClick={() => {
                const result = finishRecord(record.id);
                if (result.kind !== "incomplete") onFinished(record.id);
              }}
            >
              {region && !stamped ? `기록 마치고 ${region.name} 스탬프 받기` : "기록 마치기"}
            </button>
            <button type="button" className="button-quiet" onClick={() => go(walk?.reportable ? 3 : 2)}>
              이전
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
