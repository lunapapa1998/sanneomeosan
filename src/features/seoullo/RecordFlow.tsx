"use client";

import { useState } from "react";
import { BRAND, walkInfo, WALKS } from "@/lib/brand";
import { describeLocation, locate } from "@/lib/geo";
import { LIMITS, useJournal, type ReportState, type SeoulloRecord } from "@/lib/journal";
import { CHANNELS, CHANNELS_CHECKED_AT, SAFETY_RULES } from "./channels";
import { PhotoInput } from "./PhotoInput";
import { checkEligibility } from "./policy";

/** 외부 신고 채널에 다녀온 뒤 같은 화면으로 돌아오기 위한 표시. */
export const RESUME_KEY = "sanneomeosan:v1:resume";

const STEP_NAMES = ["길 고르기", "기록하기", "위치 확인", "걸음", "마무리"];

function formatWhen(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** 공식 채널에 붙여 넣을 수 있도록 관찰한 내용을 정리한 글. */
export function reportText(record: SeoulloRecord): string {
  const walk = walkInfo(record.walk);
  const lines = [
    "보행 불편 신고",
    `- 유형: ${walk ? `${walk.name} (${walk.description.replace(" 발견", "")})` : "미정"}`,
    `- 발견 일시: ${formatWhen(record.createdAt)}`,
    `- 위치: ${record.location.district ? `서울 ${record.location.district}` : "서울"} (정확한 위치는 신고 화면에서 직접 지정)`,
    `- 내용: ${record.note.trim() || "(내용 없음)"}`,
  ];
  if (record.altText.trim()) lines.push(`- 현장 모습: ${record.altText.trim()}`);
  return lines.join("\n");
}

/**
 * 서울路의 시선 → 걸음: 현실의 서울에서 발견한 것을 기록하고, 필요하면 공식 채널에 직접 신고한다.
 * 한 단계를 지날 때마다 이 기기에 저장되므로, 외부 앱에 다녀오거나 창을 닫아도 이어서 할 수 있다.
 */
export function RecordFlow({ recordId, onExit, onFinished }: { recordId: string; onExit: () => void; onFinished: (id: string) => void }) {
  const record = useJournal((s) => s.records.find((r) => r.id === recordId));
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
  const go = (next: number) => {
    patch({ step: next });
    window.scrollTo?.(0, 0);
    document.querySelector(".page.is-cover")?.scrollTo?.(0, 0);
  };

  const hasEvidence = record.hasPhoto || record.altText.trim().length >= 10;
  const place = describeLocation(record.location);
  const eligibility = checkEligibility({ ...record, confirmed: true });

  const checkLocation = async () => {
    setLocating(true);
    const location = await locate();
    patch({ location });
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

  return (
    <div className="flow">
      <ol className="steps" aria-label="진행 단계">
        {STEP_NAMES.map((name, i) => (
          <li key={name} aria-current={i === step ? "step" : undefined} className={i < step ? "is-done" : ""}>
            {name}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <section aria-labelledby="step-walk">
          <h2 id="step-walk">어떤 길을 발견했나요?</h2>
          <p>지금 서 있는 서울의 길에서 직접 본 것을 하나 골라 주세요.</p>
          <ul className="rules">
            {SAFETY_RULES.map((rule) => (
              <li key={rule}>{rule}</li>
            ))}
          </ul>
          <div className="walk-list" role="radiogroup" aria-label="발견한 길">
            {WALKS.map((w) => (
              <label key={w.id} className={`walk-card${record.walk === w.id ? " is-on" : ""}`}>
                <input type="radio" name="walk" checked={record.walk === w.id} onChange={() => patch({ walk: w.id })} />
                <span className="walk-number">{w.number}</span>
                <span className="walk-name">{w.name}</span>
                <span className="walk-desc">{w.description}</span>
              </label>
            ))}
          </div>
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
          <h2 id="step-sight">{BRAND.sight}</h2>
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
            <span>무엇을 발견했나요?</span>
            <textarea
              value={record.note}
              maxLength={LIMITS.note}
              placeholder="예: 지하철역 2번 출구 앞, 점자블록이 끊긴 자리에 킥보드가 놓여 있어 돌아가야 했다"
              onChange={(e) => patch({ note: e.target.value })}
            />
          </label>
          {!hasEvidence && <p className="note">사진을 남기거나, 현장의 모습을 10자 이상 글로 적으면 다음으로 갈 수 있습니다.</p>}
          <div className="flow-actions">
            <button type="button" className="button-primary" disabled={!hasEvidence || record.note.trim().length < 5} onClick={() => go(2)}>
              다음: 위치 확인
            </button>
            <button type="button" className="button-quiet" onClick={() => go(0)}>
              이전
            </button>
          </div>
        </section>
      )}

      {step === 2 && (
        <section aria-labelledby="step-place">
          <h2 id="step-place">서울 안에서 남긴 기록인가요?</h2>
          <p>
            버튼을 누르면 그때 한 번만 위치를 확인합니다. 확인은 이 기기 안에서 이루어지고, 위치를 어디로도 보내지 않습니다. 저장하는 것은
            자치구 이름과 대략적인 위치(약 100m 단위)뿐입니다.
          </p>
          <button type="button" className="button-primary" onClick={checkLocation} disabled={locating}>
            {locating ? "위치 확인하는 중" : record.location.status === "none" ? "현재 위치 확인하기" : "다시 확인하기"}
          </button>
          <div className={`result${place.ok ? " is-ok" : ""}`} role="status" aria-live="polite">
            <p className="result-title">{place.title}</p>
            <p>{place.body}</p>
          </div>
          <p className="note">
            서울 안인지는 2013년 기준 자치구 경계 자료로 판단합니다. 실제 행정구역과 수백 미터까지 다를 수 있어, 경계 근처에서는 확인하지 못한
            것으로 처리합니다. 공인된 위치 인증이 아닙니다.
          </p>
          <div className="flow-actions">
            <button type="button" className="button-primary" disabled={record.location.status === "none"} onClick={() => go(3)}>
              다음: {BRAND.walk}
            </button>
            <button type="button" className="button-quiet" onClick={() => go(1)}>
              이전
            </button>
          </div>
        </section>
      )}

      {step === 3 && (
        <section aria-labelledby="step-report">
          <h2 id="step-report">{BRAND.walk}</h2>
          {walk?.reportable ? (
            <>
              <p>
                고쳐야 할 길이라면 서울시의 공식 채널에 직접 알려 주세요. 산넘어산은 신고를 대신 접수하지 않으며, 접수되었는지 확인할 수도
                없습니다. 신고가 필요하지 않다고 판단했다면 그렇게 표시하면 됩니다.
              </p>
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
                {CHANNELS.map((c) => (
                  <li key={c.id}>
                    <h3>
                      {c.name} <span className="tag">{c.role}</span>
                    </h3>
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
              <p className="note">
                다른 앱으로 이동해도 지금까지 쓴 기록은 이 기기에 남아 있습니다. 돌아와서 이어서 하면 됩니다. 채널을 여는 것만으로는 신고한
                것으로 치지 않습니다.
              </p>
              <fieldset className="choices">
                <legend>신고 여부를 스스로 표시해 주세요</legend>
                {(
                  [
                    ["reported", "공식 채널에 직접 신고했습니다"],
                    ["not-needed", "신고가 필요하지 않은 상황이었습니다"],
                    ["pending", "아직 신고하지 않았습니다"],
                  ] as [ReportState, string][]
                ).map(([value, label]) => (
                  <label key={value}>
                    <input type="radio" name="report" checked={record.report === value} onChange={() => patch({ report: value })} /> {label}
                  </label>
                ))}
              </fieldset>
            </>
          ) : (
            <>
              <p>
                잘 만들어진 길은 신고할 일이 없습니다. 이런 길을 발견하고 기록하는 것도 서울路의 걸음입니다. 어떤 점이 좋았는지 앞 단계의
                기록에 적어 두면 충분합니다.
              </p>
              <p className="note">이 걸음은 신고 없이 다음으로 넘어갑니다.</p>
            </>
          )}
          <div className="flow-actions">
            <button
              type="button"
              className="button-primary"
              disabled={!!walk?.reportable && record.report === "pending"}
              onClick={() => {
                if (!walk?.reportable) patch({ report: "not-needed" });
                go(4);
              }}
            >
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
              <dt>발견한 길</dt>
              <dd>
                {walk?.number} {walk?.name}
              </dd>
            </div>
            <div>
              <dt>발견 시각</dt>
              <dd>{formatWhen(record.createdAt)}</dd>
            </div>
            <div>
              <dt>위치</dt>
              <dd>{record.location.status === "inside" ? `서울 ${record.location.district}` : place.title}</dd>
            </div>
            <div>
              <dt>현장 기록</dt>
              <dd>{record.hasPhoto ? "사진 있음" : "글로 남김"}</dd>
            </div>
            <div>
              <dt>내용</dt>
              <dd>{record.note}</dd>
            </div>
            <div>
              <dt>신고</dt>
              <dd>{record.report === "reported" ? "직접 신고함(자기 확인)" : "신고가 필요하지 않음"}</dd>
            </div>
          </dl>
          <label className="check">
            <input type="checkbox" checked={record.confirmed} onChange={(e) => patch({ confirmed: e.target.checked })} /> 제가 현장에서 직접
            확인한 내용입니다.
          </label>
          {!eligibility.ok && (
            <div className="result" role="status">
              <p className="result-title">이 기록은 저장되지만, 초대장으로 바꿀 수는 없습니다.</p>
              <ul className="plain">
                {eligibility.missing.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="flow-actions">
            <button
              type="button"
              className="button-primary"
              disabled={!record.confirmed}
              onClick={() => {
                patch({ done: true });
                onFinished(record.id);
              }}
            >
              기록 마치기
            </button>
            <button type="button" className="button-quiet" onClick={() => go(3)}>
              이전
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
