"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ambience } from "@/game/core/ambience";
import { useGame } from "@/game/core/store";
import { TRAVEL_LIMITS as L } from "@/lib/travel";
import { canRecord, prepareAudio, recordingType, type PreparedAudio } from "./media";

/** 한 번에 하나의 녹음만 들리게 한다. */
let playing: HTMLAudioElement | null = null;

/** 여행자의 녹음이 들리는 동안에는 기기가 만들어 내는 숲 소리를 잠시 멈춰 두 소리가 겹치지 않게 한다. */
function holdAmbience(hold: boolean): void {
  // 남산을 걷는 중이 아니면(관리자 화면 등) 환경음을 건드리지 않는다.
  if (useGame.getState().phase !== "playing") return;
  ambience.setEnabled(hold ? false : useGame.getState().profile.soundOn);
}

function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** 녹음 재생기: 재생·정지, 소리 크기, 반복. */
export function SoundPlayer({ src, seconds, label, loopByDefault }: { src: string; seconds: number | null; label: string; loopByDefault?: boolean }) {
  const audio = useRef<HTMLAudioElement>(null);
  const id = useId();
  const [on, setOn] = useState(false);
  const [at, setAt] = useState(0);
  const [loop, setLoop] = useState(!!loopByDefault);
  const [volume, setVolume] = useState(0.9);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = audio.current;
    return () => {
      if (el && playing === el) {
        playing = null;
        holdAmbience(false);
      }
    };
  }, []);

  const toggle = () => {
    const el = audio.current;
    if (!el) return;
    if (on) {
      el.pause();
      return;
    }
    if (playing && playing !== el) playing.pause();
    el.volume = volume;
    el.loop = loop;
    void el.play().catch(() => setFailed(true));
  };

  return (
    <div className="sound">
      <audio
        ref={audio}
        src={src}
        preload="none"
        onPlay={() => {
          playing = audio.current;
          holdAmbience(true);
          setOn(true);
        }}
        onPause={() => {
          if (playing === audio.current) {
            playing = null;
            holdAmbience(false);
          }
          setOn(false);
        }}
        onTimeUpdate={(e) => setAt(e.currentTarget.currentTime)}
        onError={() => setFailed(true)}
      />
      <button type="button" className="sound-toggle" onClick={toggle} aria-label={on ? `${label} 멈추기` : `${label} 듣기`} aria-pressed={on}>
        <span className={on ? "sound-icon is-stop" : "sound-icon"} aria-hidden="true" />
        <span>{on ? "멈추기" : "듣기"}</span>
      </button>
      <span className="sound-time" aria-hidden="true">
        {clock(at)}
        {seconds ? ` / ${clock(seconds)}` : ""}
      </span>
      <label className="sound-volume" htmlFor={`${id}-v`}>
        <span className="visually-hidden">{label} 소리 크기</span>
        <input
          id={`${id}-v`}
          type="range"
          min={0}
          max={100}
          step={5}
          value={Math.round(volume * 100)}
          onChange={(e) => {
            const v = Number(e.target.value) / 100;
            setVolume(v);
            if (audio.current) audio.current.volume = v;
          }}
        />
      </label>
      <label className="sound-loop">
        <input
          type="checkbox"
          checked={loop}
          onChange={(e) => {
            setLoop(e.target.checked);
            if (audio.current) audio.current.loop = e.target.checked;
          }}
        />
        <span>반복</span>
      </label>
      {failed && (
        <p className="note" role="alert">
          이 기기에서 소리를 재생하지 못했어요. 잠시 뒤에 다시 눌러 주세요.
        </p>
      )}
    </div>
  );
}

type RecorderState = "idle" | "asking" | "recording" | "working";

/**
 * 숲의 소리 담기: 바로 녹음하거나, 가지고 있는 녹음 파일을 고른다. 30초까지.
 * 바로 녹음할 수 없는 브라우저에서는 파일 고르기만 보인다.
 */
export function SoundInput({ value, onChange }: { value: PreparedAudio | null; onChange: (audio: PreparedAudio | null) => void }) {
  const [state, setState] = useState<RecorderState>("idle");
  const [elapsed, setElapsed] = useState(0);
  const [message, setMessage] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<number | null>(null);
  const recordable = canRecord();

  const release = () => {
    if (timer.current !== null) window.clearInterval(timer.current);
    timer.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    recorder.current = null;
  };

  useEffect(() => release, []);
  useEffect(() => {
    // 미리 듣기 주소는 쓰고 나면 돌려준다.
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const accept = async (blob: Blob) => {
    setState("working");
    const prepared = await prepareAudio(blob);
    setState("idle");
    if (!prepared) {
      setMessage("이 소리는 이 브라우저에서 읽지 못했어요. 다른 파일을 고르거나 바로 녹음해 주세요.");
      return;
    }
    setMessage(prepared.trimmed ? `30초가 넘어서 앞의 ${L.audioSeconds}초만 담았어요.` : "");
    setPreview(URL.createObjectURL(prepared.wav));
    onChange(prepared);
  };

  const start = async () => {
    setMessage("");
    setState("asking");
    try {
      const media = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.current = media;
      const type = recordingType();
      const rec = new MediaRecorder(media, type ? { mimeType: type } : undefined);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      rec.onstop = () => {
        const blob = new Blob(chunks, { type: rec.mimeType || type || "audio/webm" });
        release();
        void accept(blob);
      };
      recorder.current = rec;
      rec.start();
      const began = performance.now();
      setElapsed(0);
      setState("recording");
      timer.current = window.setInterval(() => {
        const seconds = (performance.now() - began) / 1000;
        setElapsed(seconds);
        // 30초가 되면 저절로 멈춘다.
        if (seconds >= L.audioSeconds && recorder.current?.state === "recording") recorder.current.stop();
      }, 200);
    } catch {
      release();
      setState("idle");
      setMessage("마이크를 쓸 수 없어요. 브라우저의 마이크 권한을 확인하거나, 녹음해 둔 파일을 골라 주세요.");
    }
  };

  const stop = () => {
    if (recorder.current?.state === "recording") recorder.current.stop();
  };

  const clear = () => {
    setPreview(null);
    setMessage("");
    onChange(null);
  };

  return (
    <div className="sound-input">
      {value && preview ? (
        <>
          <SoundPlayer src={preview} seconds={value.seconds} label="담은 소리" />
          <button type="button" className="button-quiet is-small" onClick={clear}>
            다시 담기
          </button>
        </>
      ) : state === "recording" ? (
        <div className="row">
          <p className="sound-recording" role="timer" aria-live="off">
            <span className="sound-dot" aria-hidden="true" />
            녹음 중 {clock(elapsed)} / {clock(L.audioSeconds)}
          </p>
          <button type="button" className="button-primary is-small" onClick={stop}>
            녹음 마치기
          </button>
        </div>
      ) : (
        <div className="row">
          {recordable && (
            <button type="button" className="button-quiet is-small" onClick={start} disabled={state !== "idle"}>
              {state === "asking" ? "마이크를 여는 중" : "지금 녹음하기"}
            </button>
          )}
          <label className="button-quiet is-small file-button">
            {state === "working" ? "소리를 읽는 중" : "녹음 파일 고르기"}
            <input
              type="file"
              accept="audio/*"
              disabled={state !== "idle"}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) void accept(file);
              }}
            />
          </label>
        </div>
      )}
      {!recordable && !value && <p className="note">이 브라우저에서는 바로 녹음할 수 없어요. 녹음해 둔 파일을 골라 주세요.</p>}
      {message && (
        <p className="note" role="status">
          {message}
        </p>
      )}
    </div>
  );
}
