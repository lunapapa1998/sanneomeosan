"use client";

import { useId, useRef, useState, type FormEvent, type RefObject } from "react";
import { ActivityPanel, HideUiButton } from "@/components/ActivityPanel";
import { LIMITS, useJournal } from "@/lib/journal";
import { formatClock, type TimerStatus } from "@/lib/timer";
import { LIBRARY_TEXT as T } from "./content";
import { SharedDoor, SharedOnly } from "@/features/shared/Entry";
import { DURATIONS, finishStudy, formatSpan, studyTimer, useStudyUi, type BookmarkDraft, type SeatMode } from "./study";

/**
 * 창가 자리의 작은 화면. 서로 다른 두 가지 일을 따로 보여 준다.
 * - 책 읽기: 쉬며 감상하는 시간. 창밖 풍경이 주인공이고, 마음에 남은 문장을 책갈피로 남긴다. 타이머가 없다.
 * - 몰입하기(16차까지 집중하기): 공부와 업무를 위한 타이머. 시간 고르기와 시계, 기록만 둔다.
 * 3D의 창가 자리와 "글로 둘러보기"가 같은 화면을 쓴다. 풍경을 가리지 않도록 통째로 접어 둘 수 있다.
 */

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
      ? "몰입 시작"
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
  else if (status === "paused") line = "잠시 쉬는 중";
  else if (planned !== null) line = `${formatSpan(planned)} 동안 몰입해요.`;
  else line = "시간을 정하지 않고 재고 있어요.";

  return (
    <>
      {idle ? (
        <fieldset className="library-fieldset">
          <legend>몰입할 시간</legend>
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
          <span className="library-clock-label">{planned !== null ? "남은 시간" : "몰입한 시간"}</span>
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
            {status === "done" ? "시간 다시 고르기" : "몰입 종료"}
          </button>
        )}
      </div>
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
      notice: `문장을 저장했어요. ‘${T.read.views.mine}’에서 볼 수 있어요.`,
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
    </form>
  );
}

/** 몰입 기록: 날짜와 시간을 그대로 보여 준다(16차까지의 기록과 같은 저장소). */
function StudyLogs() {
  const studies = useJournal((s) => s.studies);
  const [all, setAll] = useState(false);
  const total = studies.reduce((sum, s) => sum + s.seconds, 0);
  const today = studies.reduce((sum, s) => sum + (isToday(s.at) ? s.seconds : 0), 0);
  const shown = all ? studies : studies.slice(0, SHORT_LIST);

  if (studies.length === 0) return <p className="note">아직 몰입 기록이 없어요. 몰입을 시작하고 종료하면 여기에 쌓입니다.</p>;
  return (
    <>
      <p className="library-total">
        오늘 {formatSpan(today)} · 지금까지 {formatSpan(total)} ({studies.length}번)
      </p>
      <ul className="library-list">
        {shown.map((s) => (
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
        <button type="button" className="link-button library-more" onClick={() => setAll(!all)} aria-expanded={all}>
          {all ? "최근 기록만 보기" : `몰입 기록 모두 보기 (${studies.length}번)`}
        </button>
      )}
    </>
  );
}

/** 내 책갈피: 내가 남긴 문장과, 다른 여행자의 책갈피에서 담아 온 문장. 날짜를 함께 보여 준다. */
function MyBookmarks() {
  const bookmarks = useJournal((s) => s.bookmarks);
  const removeBookmark = useJournal((s) => s.removeBookmark);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [returnId, setReturnId] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const shown = all ? bookmarks : bookmarks.slice(0, SHORT_LIST);

  const remove = (id: string) => {
    removeBookmark(id);
    setConfirmId(null);
    useStudyUi.setState({ notice: "문장을 지웠어요." });
    // 지운 버튼과 함께 초점이 사라지지 않도록 목록 제목으로 옮긴다.
    heading.current?.focus();
  };

  return (
    <>
      <h3 ref={heading} className="library-h" tabIndex={-1}>
        저장한 문장
      </h3>
      {bookmarks.length === 0 ? (
        <p className="note">아직 저장한 문장이 없어요. ‘{T.read.views.write}’에서 책 속 한 줄을 적어 보세요.</p>
      ) : (
        <>
          <ul className="library-list">
            {shown.map((b) => (
              <li key={b.id} className="library-bookmark">
                <blockquote>{b.sentence}</blockquote>
                <p className="library-source">
                  {b.title} · {b.author}
                </p>
                {b.from && <p className="note">{b.from} 님의 책갈피에서 담아 온 문장</p>}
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
            <button type="button" className="link-button library-more" onClick={() => setAll(!all)} aria-expanded={all}>
              {all ? "최근 문장만 보기" : `저장한 문장 모두 보기 (${bookmarks.length}개)`}
            </button>
          )}
        </>
      )}
      <p className="note">내 책갈피는 이 기기에만 저장됩니다.</p>
    </>
  );
}

/** 책 읽기: 풍경 곁에서 쉬는 화면이 기본이고, 문장 남기기와 내 책갈피는 고를 때만 펼친다. */
function ReadPanel({ mode, switchable }: { mode: "seat" | "tour"; switchable: boolean }) {
  const view = useStudyUi((s) => s.readView);
  const notice = useStudyUi((s) => s.notice);
  const setView = (readView: "rest" | "write" | "mine") => useStudyUi.setState({ readView, notice: "" });
  return (
    <ActivityPanel title={T.read.title}>
      {mode === "seat" && <p className="library-rest">{T.read.rest}</p>}
      <div className="choice-row library-views" role="group" aria-label="책 읽기에서 할 일">
        <button type="button" className="choice" aria-pressed={view === "write"} onClick={() => setView(view === "write" ? "rest" : "write")}>
          {T.read.views.write}
        </button>
        <button type="button" className="choice" aria-pressed={view === "mine"} onClick={() => setView(view === "mine" ? "rest" : "mine")}>
          {T.read.views.mine}
        </button>
        <SharedOnly>
          <SharedDoor kind="bookmark" label="여행자의 책갈피" small />
        </SharedOnly>
      </div>
      {/* 쓰던 글이 화면을 오가도 지워지지 않게, 글 쓰는 화면은 그려 둔 채 가리기만 한다. */}
      <div className="library-pane" hidden={view !== "write"}>
        <BookmarkPane />
      </div>
      {view === "mine" && (
        <div className="library-pane">
          <MyBookmarks />
        </div>
      )}
      <p className="library-notice" role="status">
        {notice}
      </p>
      {mode === "seat" && (
        <div className="library-foot">
          {switchable && (
            <button type="button" className="link-button" onClick={() => useStudyUi.setState({ mode: "focus", notice: "" })}>
              {T.read.toFocus}
            </button>
          )}
          <HideUiButton />
        </div>
      )}
    </ActivityPanel>
  );
}

/** 몰입하기: 시간 고르기와 시계가 전부다. 기록은 접어 둔다. */
function FocusPanel({ mode, switchable }: { mode: "seat" | "tour"; switchable: boolean }) {
  const status = studyTimer((s) => s.status);
  const planned = studyTimer((s) => s.planned);
  // 타이머는 1초에 네 번 갱신되지만 화면은 초가 바뀔 때만 다시 그린다.
  const seconds = studyTimer((s) => Math.floor(s.elapsed));
  const notice = useStudyUi((s) => s.notice);

  const shown = planned !== null ? Math.max(0, planned - seconds) : seconds;
  let collapsedLabel: string | undefined;
  if (status === "done") collapsedLabel = "몰입할 시간을 채웠어요";
  else if (status === "paused") collapsedLabel = `잠시 쉬는 중 ${formatClock(shown)}`;
  else if (status === "running") collapsedLabel = `${planned !== null ? "남은 시간" : "몰입한 시간"} ${formatClock(shown)}`;

  return (
    <ActivityPanel title={T.focus.title} collapsedLabel={collapsedLabel}>
      <div className="library-pane">
        <TimerPane status={status} planned={planned} seconds={seconds} />
      </div>
      <details className="library-fold">
        <summary>{T.focus.records}</summary>
        <StudyLogs />
      </details>
      <p className="library-notice" role="status">
        {notice}
      </p>
      {mode === "seat" && (
        <div className="library-foot">
          {switchable && status === "idle" && (
            <button type="button" className="link-button" onClick={() => useStudyUi.setState({ mode: "read", readView: "rest", notice: "" })}>
              {T.focus.toRead}
            </button>
          )}
          <HideUiButton />
        </div>
      )}
    </ActivityPanel>
  );
}

/**
 * 의자에 앉았을 때의 화면. 3D에서는 지금 하는 일(책 읽기 또는 몰입하기) 하나만 보이고,
 * 글로 둘러보기에서는 두 가지를 나란히 따로 보여 준다.
 */
export function StudyPanel({ mode, only }: { mode: "seat" | "tour"; only?: SeatMode }) {
  const current = useStudyUi((s) => s.mode);
  const kind = only ?? current;
  return (
    <div className={`library-study is-${mode} is-${kind}`}>{kind === "read" ? <ReadPanel mode={mode} switchable={!only} /> : <FocusPanel mode={mode} switchable={!only} />}</div>
  );
}
