"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  callSquirrel,
  closeSquirrelTalk,
  SQUIRREL_KIND,
  SQUIRREL_LINES,
  SQUIRREL_NAME,
  SQUIRREL_TITLE,
  talkFeedback,
  talkGuardian,
  talkGuide,
  talkMenu,
  useSquirrel,
} from "@/game/core/squirrelState";
import { useGame } from "@/game/core/store";
import type { SpaceId } from "@/game/core/types";
import { removePost, sendPost, TravelFailure } from "@/features/shared/api";
import { getSpaceInfo } from "@/game/spaces/info";
import { BRAND } from "@/lib/brand";
import {
  FEEDBACK_KEEP_AFTER_CONFIRM_DAYS,
  FEEDBACK_KEEP_UNCONFIRMED_DAYS,
  FEEDBACK_PLACES,
  FEEDBACK_TOPICS,
  sharedContentOn,
  TRAVEL_ERRORS,
  TRAVEL_LIMITS,
  type FeedbackTopic,
} from "@/lib/travel";

/**
 * 날다람쥐 남산골 밤주먹과의 대화(17차, 18차에 이름을 바꿈). 걷던 공간 위에 작은 창으로 뜬다(화면을 넘기지 않는다).
 * - 처음 만났을 때(튜토리얼): 한 번에 한 마디씩, 다음·닫기.
 * - 그 뒤 말을 걸면: 재방문 인사와 메뉴 ① 말 걸기(공간 안내, 숲을 지키는 이야기) ② 의견 전달하기.
 * 의견은 실제로 서버에 저장되어 관리자 화면의 "여행자 의견"에서 읽힌다. 서버가 저장했다고 답한 뒤에만 보냈다고 알린다.
 * 의견은 공개되지 않는다. 운영자가 확인하면 확인한 때부터 7일 뒤, 확인하지 않아도 보낸 때부터 90일 뒤 지워진다(17차 검토).
 * 18차 정정: 의견을 읽는 사람은 운영자 "후암동 불주먹"(BRAND.operator)이다. 날다람쥐는 전해 주는 창구라, 화면에서 둘을 나눠 적는다.
 * 보낸 바로 뒤의 화면에서 본인이 보낸 의견을 지울 수 있다(지우기 전에 한 번 더 묻는다). 서버는 본인의 글만 지운다.
 */
export function SquirrelTalk({ spaceId }: { spaceId: SpaceId }) {
  const open = useSquirrel((s) => s.open);
  const near = useSquirrel((s) => s.near);
  const view = useSquirrel((s) => s.view);
  const tutorial = useSquirrel((s) => s.tutorial);
  const lines = useSquirrel((s) => s.lines);
  const index = useSquirrel((s) => s.index);
  const here = useSquirrel((s) => s.count > 0 && s.spaceId === spaceId);

  // Esc 로도 닫는다(의견을 적는 중에는 Esc 로 닫지 않는다: 적던 글이 사라지지 않게).
  useEffect(() => {
    if (!open || view === "feedback") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Escape") closeSquirrelTalk();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, view]);

  if (!here) return null;

  if (!open) {
    if (!near) return null;
    return (
      <button type="button" className="squirrel-call" onClick={callSquirrel}>
        {SQUIRREL_NAME}에게 말 걸기
      </button>
    );
  }

  const head = (
    <p className="squirrel-talk-name">
      {SQUIRREL_NAME} <span>{SQUIRREL_TITLE}</span>
      <span className="visually-hidden">, {SQUIRREL_KIND}</span>
    </p>
  );

  if (view === "feedback") {
    return (
      <section className="squirrel-talk is-form" role="dialog" aria-label={`${SQUIRREL_NAME}에게 의견 전달하기`}>
        {head}
        <FeedbackForm spaceId={spaceId} />
      </section>
    );
  }

  if (view === "menu") {
    return (
      <section className="squirrel-talk" role="dialog" aria-label={`${SQUIRREL_NAME}과의 대화`}>
        {head}
        <p className="squirrel-talk-line" aria-live="polite">
          {lines[0]}
        </p>
        <div className="squirrel-talk-menu">
          <button type="button" className="button-primary is-small" onClick={talkGuide}>
            말 걸기
          </button>
          <button type="button" className="button-quiet is-small" onClick={talkGuardian}>
            숲을 지키는 이야기
          </button>
          {sharedContentOn() && (
            <button type="button" className="button-quiet is-small" onClick={talkFeedback}>
              의견 전달하기
            </button>
          )}
          <button type="button" className="link-button" onClick={closeSquirrelTalk}>
            닫기
          </button>
        </div>
      </section>
    );
  }

  const last = index >= lines.length - 1;
  return (
    <section className="squirrel-talk" role="dialog" aria-label={`${SQUIRREL_NAME}과의 대화`}>
      {head}
      <p className="squirrel-talk-line" aria-live="polite">
        {lines[index]}
      </p>
      <div className="squirrel-talk-actions">
        {!last && (
          <button type="button" className="button-primary is-small" onClick={() => useSquirrel.setState({ index: index + 1 })}>
            다음
          </button>
        )}
        {last && !tutorial && (
          <button type="button" className="button-quiet is-small" onClick={talkMenu}>
            다른 이야기
          </button>
        )}
        <button type="button" className={last ? "button-primary is-small" : "button-quiet is-small"} onClick={closeSquirrelTalk}>
          {last ? "고마워" : "닫기"}
        </button>
      </div>
    </section>
  );
}

/** 의견 전달하기. 닉네임과 지금 장소, 보낸 시각(서버가 적는다)이 함께 간다. */
function FeedbackForm({ spaceId }: { spaceId: SpaceId }) {
  const nickname = useGame((s) => s.profile.nickname).trim().slice(0, TRAVEL_LIMITS.nickname) || "여행자";
  const [topic, setTopic] = useState<FeedbackTopic | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // 보낸 의견의 번호(본인이 바로 지울 때 쓴다). 화면을 닫으면 잊는다(기기에 남기지 않는다).
  const [sentId, setSentId] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [removed, setRemoved] = useState(false);
  const placeName = getSpaceInfo(spaceId)?.name ?? "";
  const place = FEEDBACK_PLACES.find((p) => p === placeName) ?? null;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!topic) return setError("어떤 이야기인지 하나를 골라 주세요.");
    if (!text.trim()) return setError("전할 이야기를 적어 주세요.");
    const form = new FormData();
    form.set("kind", "feedback");
    form.set("nickname", nickname);
    // 의견은 공개되지 않는다. 아래 안내(함께 가는 것, 7일 뒤 삭제)를 보고 보내기를 누른 것을 확인으로 본다.
    form.set("consent", "yes");
    form.set("topic", topic);
    form.set("body", text.trim());
    if (place) form.set("place", place);
    setBusy(true);
    setError("");
    try {
      const post = await sendPost(form);
      setSentId(post.id);
    } catch (failure) {
      const code = failure instanceof TravelFailure ? failure.code : "server";
      setError(TRAVEL_ERRORS[code] ?? TRAVEL_ERRORS.server);
    } finally {
      setBusy(false);
    }
  };

  // 본인이 보낸 의견 지우기(지우기 전에 한 번 더 묻는다).
  const remove = async () => {
    if (!sentId || busy) return;
    setBusy(true);
    setError("");
    try {
      await removePost(sentId);
      setRemoved(true);
      setAsking(false);
    } catch (failure) {
      const code = failure instanceof TravelFailure ? failure.code : "server";
      setError(TRAVEL_ERRORS[code] ?? TRAVEL_ERRORS.server);
    } finally {
      setBusy(false);
    }
  };

  if (sentId) {
    return (
      <>
        <p className="squirrel-talk-line" role="status">
          {removed ? "보낸 의견을 지웠어요." : `의견을 보냈어요. 운영자 ${BRAND.operator}이 관리자 화면에서 확인합니다.`}
        </p>
        {!removed &&
          (asking ? (
            <div className="squirrel-feedback-ask" role="group" aria-label="보낸 의견 지우기">
              <p className="note">이 의견을 지울까요? 지우면 운영자도 볼 수 없고 되돌릴 수 없어요.</p>
              <div className="squirrel-talk-actions">
                <button type="button" className="button-quiet is-small" disabled={busy} onClick={remove}>
                  {busy ? "지우는 중" : "네, 지울게요"}
                </button>
                <button type="button" className="link-button" disabled={busy} onClick={() => setAsking(false)}>
                  그대로 둘게요
                </button>
              </div>
            </div>
          ) : (
            <button type="button" className="link-button squirrel-feedback-remove" onClick={() => setAsking(true)}>
              보낸 의견 지우기
            </button>
          ))}
        {error && (
          <p className="shared-error" role="alert">
            {error}
          </p>
        )}
        <div className="squirrel-talk-actions">
          <button type="button" className="button-quiet is-small" onClick={talkMenu}>
            다른 이야기
          </button>
          <button type="button" className="button-primary is-small" onClick={closeSquirrelTalk}>
            고마워
          </button>
        </div>
      </>
    );
  }

  return (
    <form className="squirrel-feedback" onSubmit={submit} noValidate>
      <p className="squirrel-talk-line">{SQUIRREL_LINES.feedback}</p>
      <fieldset className="squirrel-feedback-topics">
        <legend className="visually-hidden">어떤 이야기인가요?</legend>
        {FEEDBACK_TOPICS.map((t) => (
          <button key={t} type="button" className="choice" aria-pressed={topic === t} onClick={() => setTopic(t)}>
            {t}
          </button>
        ))}
      </fieldset>
      <label className="field">
        <span className="visually-hidden">전할 이야기</span>
        <textarea value={text} rows={3} maxLength={TRAVEL_LIMITS.feedback} placeholder="불편했던 점, 바라는 점, 새로운 아이디어를 적어 주세요." onChange={(e) => setText(e.target.value)} />
      </label>
      <p className="note squirrel-feedback-note">
        닉네임({nickname}){place ? `, 지금 있는 곳(${place})` : ""}, 보낸 시각이 함께 전해져요. 다른 여행자에게는 보이지 않고 운영자 {BRAND.operator}만 읽어요. 운영자가 확인하면 그때부터 {FEEDBACK_KEEP_AFTER_CONFIRM_DAYS}일 뒤, 확인하지 않아도 보낸 날부터 {FEEDBACK_KEEP_UNCONFIRMED_DAYS}일 뒤 지워져요.
      </p>
      {error && (
        <p className="shared-error" role="alert">
          {error}
        </p>
      )}
      <div className="squirrel-talk-actions">
        <button type="submit" className="button-primary is-small" disabled={busy}>
          {busy ? "보내는 중" : "의견 보내기"}
        </button>
        <button type="button" className="button-quiet is-small" onClick={talkMenu} disabled={busy}>
          돌아가기
        </button>
      </div>
    </form>
  );
}
