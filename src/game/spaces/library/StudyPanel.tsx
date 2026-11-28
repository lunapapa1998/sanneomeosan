"use client";

import { useId, useRef, useState, type FormEvent, type RefObject } from "react";
import { ActivityPanel, HideUiButton } from "@/components/ActivityPanel";
import { LIMITS, useJournal } from "@/lib/journal";
import { formatClock, type TimerStatus } from "@/lib/timer";
import { LIBRARY_TEXT as T } from "./content";
import { SharedDoor, SharedOnly } from "@/features/shared/Entry";
import { DURATIONS, finishStudy, formatSpan, studyTimer, useStudyUi, type BookmarkDraft } from "./study";

/**
 * 창가 자리의 작은 화면: 공부 타이머, 문장 남기기, 내 기록.
 * 3D의 창가 자리와 "글로 둘러보기"가 같은 화면을 쓴다.
 * 풍경을 가리지 않도록 한 번에 한 가지만 보여 주고, 통째로 접어 둘 수 있다.
 */

type View = "timer" | "bookmark" | "records";
const VIEWS: { id: View; label: string }[] = [
  { id: "timer", label: T.panel.views.timer },
  { id: "bookmark", label: T.panel.views.bookmark },
  { id: "records", label: T.panel.views.records },
];

const SHORT_LIST = 5;

const whenFormat = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", hour: "numeric", minute: "2-digit" });
const dayFormat = new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "long", day: "numeric" });

function formatDate(format: Intl.DateTimeFormat, iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : format.format(date);
}

function isToday(iso: string): boolean {
  return new Date(iso).toDateString() === new Date().toDateString();
}

function TimerPane({ status, planned, seconds }: { status: TimerStatus; planned: number | null; seconds: number }) {
  const choice = useStudyUi((s) => s.choice);
  const awake = useStudyUi((s) => s.awake);
  const mainRef = useRef<HTMLButtonElement>(null);
  const idle = status === "idle";
  const shown = planned !== null ? Math.max(0, planned - seconds) : seconds;

  // 가운데 버튼은 상태가 바뀌어도 같은 자리에 남는다. 키보드 초점이 버튼과 함께 사라지지 않게 하기 위함이다.
  const main =
    status === "idle"
      ? "시작하기"
      : status === "running"
        ? "잠시 멈추기"
        : status === "paused"
          ? "이어서 하기"
          : "한 번 더 하기";
  const onMain = () => {
    const timer = studyTimer.getState();
    if (status === "running") timer.pause();
    else if (status === "paused") timer.resume();
    else {
      useStudyUi.setState({ notice: "" });
      timer.start(status === "done" ? planned : choice);
    }
  };
  const onSecond = () => {
    if (status === "done") studyTimer.getState().reset();
    else finishStudy("button");
    mainRef.current?.focus();
  };

  let line: string;
  if (status === "done") line = planned !== null ? `${formatSpan(planned)}을 채웠어요.` : "";
  else if (status === "paused") line = "잠시 멈췄어요.";
  else if (planned !== null) line = `${formatSpan(planned)} 동안 공부해요.`;
  else line = "시간을 정하지 않고 재고 있어요.";

  return (
    <>
      {idle ? (
        <fieldset className="library-fieldset">
          <legend>공부할 시간</legend>
          <div className="choice-row">
            {DURATIONS.map((d) => (
              <button
                key={d.label}
                type="button"
                className="choice"
                aria-pressed={choice === d.seconds}
                onClick={() => useStudyUi.setState({ choice: d.seconds })}
              >
                {d.label}
              </button>
            ))}
          </div>
        </fieldset>
      ) : (
        <div className="library-clock">
          <span className="library-clock-label">{planned !== null ? "남은 시간" : "공부한 시간"}</span>
          <span className="clock" role="timer">
            {formatClock(shown)}
          </span>
          {line && <p className="note">{line}</p>}
        </div>
      )}
      <div className="library-actions">
        <button ref={mainRef} type="button" className="button-primary is-small" onClick={onMain}>
          {main}
        </button>
        {!idle && (
          <button type="button" className="button-quiet is-small" onClick={onSecond}>
            {status === "done" ? "시간 다시 고르기" : "마치기"}
          </button>
        )}
      </div>
      {idle && <p className="note">자유는 시간을 정하지 않고 잽니다. 마치면 공부한 시간이 기록돼요.</p>}
      {awake && <p className="note">타이머가 도는 동안 화면이 꺼지지 않게 해 두었어요.</p>}
    </>
  );
}

function BookmarkPane() {
  const draft = useStudyUi((s) => s.draft);
  const addBookmark = useJournal((s) => s.addBookmark);
  const [error, setError] = useState<{ field: keyof BookmarkDraft; text: string } | null>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const authorRef = useRef<HTMLInputElement>(null);
  const sentenceRef = useRef<HTMLTextAreaElement>(null);
  const errorId = useId();

  const change = (patch: Partial<BookmarkDraft>) => {
    useStudyUi.setState({ draft: { ...useStudyUi.getState().draft, ...patch } });
    if (error) setError(null);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const checks: { field: keyof BookmarkDraft; text: string; ref: RefObject<HTMLInputElement | HTMLTextAreaElement | null> }[] = [
      { field: "title", text: "책 제목을 적어 주세요.", ref: titleRef },
      { field: "author", text: "저자를 적어 주세요.", ref: authorRef },
      { field: "sentence", text: "남길 문장을 적어 주세요.", ref: sentenceRef },
    ];
    const missing = checks.find((c) => !draft[c.field].trim());
    if (missing) {
      setError({ field: missing.field, text: missing.text });
      missing.ref.current?.focus();
      return;
    }
    addBookmark(draft);
    // 같은 책에서 문장을 이어 남기기 쉽도록 책 제목과 저자는 그대로 둔다.
    useStudyUi.setState({
      draft: { ...draft, sentence: "", memo: "" },
      notice: `문장을 저장했어요. ‘${T.panel.views.records}’에서 볼 수 있어요.`,
    });
    sentenceRef.current?.focus();
  };

  const invalid = (field: keyof BookmarkDraft) => (error?.field === field ? { "aria-invalid": true, "aria-describedby": errorId } : {});

  return (
    <form className="library-form" onSubmit={submit} noValidate>
      <div className="library-pair">
        <label className="field">
          <span>책 제목</span>
          <input
            ref={titleRef}
            type="text"
            value={draft.title}
            maxLength={LIMITS.title}
            autoComplete="off"
            aria-required="true"
            onChange={(e) => change({ title: e.target.value })}
            {...invalid("title")}
          />
        </label>
        <label className="field">
          <span>저자</span>
          <input
            ref={authorRef}
            type="text"
            value={draft.author}
            maxLength={LIMITS.author}
            autoComplete="off"
            aria-required="true"
            onChange={(e) => change({ author: e.target.value })}
            {...invalid("author")}
          />
        </label>
      </div>
      <div className="library-field">
        <label className="field">
          <span>문장</span>
          <textarea
            ref={sentenceRef}
            value={draft.sentence}
            maxLength={LIMITS.sentence}
            rows={3}
            aria-required="true"
            onChange={(e) => change({ sentence: e.target.value })}
            {...invalid("sentence")}
          />
        </label>
        {/* 글자 수는 이름표 밖에 둔다. 이름표 안에 있으면 입력 칸의 이름이 "문장 0/300"으로 읽힌다. */}
        <span className="library-count" aria-hidden="true">
          {draft.sentence.length}/{LIMITS.sentence}
        </span>
      </div>
      <label className="field">
        <span>메모 (적지 않아도 돼요)</span>
        <textarea
          className="library-memo"
          value={draft.memo}
          maxLength={LIMITS.memo}
          rows={2}
          onChange={(e) => change({ memo: e.target.value })}
        />
      </label>
      {error && (
        <p id={errorId} className="library-error" role="alert">
          {error.text}
        </p>
      )}
      <div className="library-actions">
        <button type="submit" className="button-primary is-small">
          문장 저장하기
        </button>
      </div>
      <SharedOnly>
        <p className="note">
          여기에 저장한 문장은 나만 봅니다. <SharedDoor kind="bookmark" label="다른 여행자의 책갈피 보기" small />
        </p>
      </SharedOnly>
    </form>
  );
}

function RecordsPane() {
  const studies = useJournal((s) => s.studies);
  const bookmarks = useJournal((s) => s.bookmarks);
  const removeBookmark = useJournal((s) => s.removeBookmark);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [returnId, setReturnId] = useState<string | null>(null);
  const [allStudies, setAllStudies] = useState(false);
  const [allBookmarks, setAllBookmarks] = useState(false);
  const bookmarkHeading = useRef<HTMLHeadingElement>(null);

  const total = studies.reduce((sum, s) => sum + s.seconds, 0);
  const today = studies.reduce((sum, s) => sum + (isToday(s.at) ? s.seconds : 0), 0);
  const shownStudies = allStudies ? studies : studies.slice(0, SHORT_LIST);
  const shownBookmarks = allBookmarks ? bookmarks : bookmarks.slice(0, SHORT_LIST);

  const remove = (id: string) => {
    removeBookmark(id);
    setConfirmId(null);
    useStudyUi.setState({ notice: "문장을 지웠어요." });
    // 지운 버튼과 함께 초점이 사라지지 않도록 목록 제목으로 옮긴다.
    bookmarkHeading.current?.focus();
  };

  return (
    <>
      <h3 className="library-h">공부 기록</h3>
      {studies.length === 0 ? (
        <p className="note">아직 공부 기록이 없어요. ‘{T.panel.views.timer}’에서 타이머를 시작하고 마치면 여기에 쌓입니다.</p>
      ) : (
        <>
          <p className="library-total">
            오늘 {formatSpan(today)} · 지금까지 {formatSpan(total)} ({studies.length}번)
          </p>
          <ul className="library-list">
            {shownStudies.map((s) => (
              <li key={s.id} className="library-log">
                <time dateTime={s.at}>{formatDate(whenFormat, s.at)}</time>
                <span>
                  {formatSpan(s.seconds)}
                  {s.planned === null ? " (자유)" : s.seconds >= s.planned ? " (다 채움)" : ` (${formatSpan(s.planned)} 가운데)`}
                </span>
              </li>
            ))}
          </ul>
          {studies.length > SHORT_LIST && (
            <button type="button" className="link-button library-more" onClick={() => setAllStudies(!allStudies)} aria-expanded={allStudies}>
              {allStudies ? "최근 공부 기록만 보기" : `공부 기록 모두 보기 (${studies.length}번)`}
            </button>
          )}
        </>
      )}

      <h3 ref={bookmarkHeading} className="library-h" tabIndex={-1}>
        저장한 문장
      </h3>
      {bookmarks.length === 0 ? (
        <p className="note">아직 저장한 문장이 없어요. ‘{T.panel.views.bookmark}’에서 책 속 한 줄을 적어 보세요.</p>
      ) : (
        <>
          <ul className="library-list">
            {shownBookmarks.map((b) => (
              <li key={b.id} className="library-bookmark">
                <blockquote>{b.sentence}</blockquote>
                <p className="library-source">
                  {b.title} · {b.author}
                </p>
                {b.memo && <p className="note">{b.memo}</p>}
                <div className="library-row">
                  <time dateTime={b.at}>{formatDate(dayFormat, b.at)}</time>
                  {confirmId === b.id ? (
                    <>
                      <span>이 문장을 지울까요?</span>
                      <button type="button" className="link-button" onClick={() => remove(b.id)}>
                        정말 지우기
                      </button>
                      <button
                        type="button"
                        className="link-button"
                        autoFocus
                        onClick={() => {
                          setConfirmId(null);
                          setReturnId(b.id);
                        }}
                      >
                        그대로 두기
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="link-button"
                      autoFocus={returnId === b.id}
                      aria-label={`‘${b.title}’의 문장 지우기`}
                      onClick={() => {
                        setReturnId(null);
                        setConfirmId(b.id);
                      }}
                    >
                      지우기
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
          {bookmarks.length > SHORT_LIST && (
            <button type="button" className="link-button library-more" onClick={() => setAllBookmarks(!allBookmarks)} aria-expanded={allBookmarks}>
              {allBookmarks ? "최근 문장만 보기" : `저장한 문장 모두 보기 (${bookmarks.length}개)`}
            </button>
          )}
        </>
      )}
      <p className="note">기록은 이 기기에만 저장됩니다. 브라우저 데이터를 지우면 함께 사라져요.</p>
    </>
  );
}

export function StudyPanel({ mode }: { mode: "seat" | "tour" }) {
  const [view, setView] = useState<View>("timer");
  const status = studyTimer((s) => s.status);
  const planned = studyTimer((s) => s.planned);
  // 타이머는 1초에 네 번 갱신되지만 화면은 초가 바뀔 때만 다시 그린다.
  const seconds = studyTimer((s) => Math.floor(s.elapsed));
  const notice = useStudyUi((s) => s.notice);

  const shown = planned !== null ? Math.max(0, planned - seconds) : seconds;
  let collapsedLabel: string | undefined;
  if (status === "done") collapsedLabel = "공부 시간을 채웠어요";
  else if (status === "paused") collapsedLabel = `잠시 멈춤 ${formatClock(shown)}`;
  else if (status === "running") collapsedLabel = `${planned !== null ? "남은 시간" : "공부한 시간"} ${formatClock(shown)}`;

  return (
    <div className={`library-study is-${mode}`}>
      <ActivityPanel title={T.panel.title} collapsedLabel={collapsedLabel}>
        <div className="choice-row library-views" role="group" aria-label="창가 자리에서 할 일">
          {VIEWS.map((v) => (
            <button key={v.id} type="button" className="choice" aria-pressed={view === v.id} onClick={() => setView(v.id)}>
              {v.label}
            </button>
          ))}
        </div>
        {/* 세 화면을 모두 그려 두고 하나만 보인다. 쓰던 글이 화면을 오가도 지워지지 않는다. */}
        <div className="library-pane" hidden={view !== "timer"}>
          <TimerPane status={status} planned={planned} seconds={seconds} />
        </div>
        <div className="library-pane" hidden={view !== "bookmark"}>
          <BookmarkPane />
        </div>
        <div className="library-pane" hidden={view !== "records"}>
          <RecordsPane />
        </div>
        <p className="library-notice" role="status">
          {notice}
        </p>
        {mode === "seat" && (
          <div className="library-foot">
            <HideUiButton />
          </div>
        )}
      </ActivityPanel>
    </div>
  );
}
