"use client";

import { useEffect, useRef, useState } from "react";
import { LIMITS } from "@/lib/journal";
import { deletePhoto, loadPhoto, savePhoto, shrinkFile, shrinkToJpeg } from "@/lib/photoStore";

type CameraState = "off" | "starting" | "live" | "denied" | "unavailable" | "unsupported";

interface Props {
  recordId: string;
  hasPhoto: boolean;
  altText: string;
  onPhoto: (hasPhoto: boolean) => void;
  onAltText: (text: string) => void;
}

/**
 * 현장 기록 남기기: 카메라로 찍기, 사진 파일 고르기, 또는 사진 없이 글로 남기기.
 * 카메라 권한은 "카메라로 찍기"를 눌렀을 때만 요청한다. 거부해도 다른 두 방법이 남아 있다.
 * 사진은 줄여서 이 기기에만 저장한다.
 */
export function PhotoInput({ recordId, hasPhoto, altText, onPhoto, onAltText }: Props) {
  const [camera, setCamera] = useState<CameraState>("off");
  const [preview, setPreview] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  // 카메라 화면이 실제로 나오기 전에는 찍을 수 없다(빈 화면이 찍히거나 아무 일도 일어나지 않는 것을 막는다).
  const [videoReady, setVideoReady] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);

  const stop = () => {
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
  };

  // 저장된 사진이 있으면 미리보기로 보여 준다.
  useEffect(() => {
    let url: string | null = null;
    let cancelled = false;
    if (hasPhoto) {
      loadPhoto(recordId).then((blob) => {
        if (cancelled || !blob) return;
        url = URL.createObjectURL(blob);
        setPreview(url);
      });
    }
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [recordId, hasPhoto]);

  useEffect(() => stop, []);

  // 카메라가 켜지면 영상 요소에 연결한다. 요소가 화면에 그려진 뒤에 실행되는 자리라서,
  // 기기가 느려 그리기가 늦어져도 연결을 놓치지 않는다(놓치면 "카메라 준비 중"에서 멈춘다).
  useEffect(() => {
    if (camera !== "live") return;
    const el = video.current;
    if (!el || !stream.current) return;
    el.srcObject = stream.current;
    void el.play().catch(() => undefined);
  }, [camera]);

  const startCamera = async () => {
    setMessage("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setCamera("unsupported");
      return;
    }
    setCamera("starting");
    setVideoReady(false);
    try {
      const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } }, audio: false });
      stream.current = media;
      // 영상 요소는 아래의 효과에서 연결한다(화면에 그려진 뒤여야 하므로).
      setCamera("live");
    } catch (err) {
      const name = err instanceof DOMException ? err.name : "";
      setCamera(name === "NotAllowedError" || name === "SecurityError" ? "denied" : "unavailable");
    }
  };

  const keep = async (blob: Blob | null) => {
    if (!blob) {
      setMessage("사진을 저장하지 못했습니다. 다시 시도하거나 글로 남겨 주세요.");
      return;
    }
    await savePhoto(recordId, blob);
    onPhoto(true);
    setMessage("사진을 이 기기에 저장했습니다.");
  };

  const capture = async () => {
    const el = video.current;
    if (!el || !el.videoWidth) return;
    const blob = await shrinkToJpeg(el, el.videoWidth, el.videoHeight);
    stop();
    setCamera("off");
    await keep(blob);
  };

  const pick = async (file: File | undefined) => {
    if (!file) return;
    const blob = await shrinkFile(file);
    if (!blob) setMessage("사진 파일만 쓸 수 있습니다.");
    else await keep(blob);
  };

  const remove = async () => {
    await deletePhoto(recordId);
    setPreview(null);
    onPhoto(false);
    setMessage("사진을 지웠습니다.");
  };

  return (
    <div className="photo-input">
      {hasPhoto && preview ? (
        <figure className="photo-preview">
          {/* 기기 안의 사진을 그대로 보여 주므로 최적화 이미지 컴포넌트를 쓰지 않는다. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt="내가 남긴 현장 사진" />
          <figcaption>
            <button type="button" className="button-quiet is-small" onClick={remove}>
              사진 지우기
            </button>
          </figcaption>
        </figure>
      ) : camera === "live" ? (
        <div className="photo-live">
          <video ref={video} playsInline muted aria-label="카메라 화면" onLoadedData={() => setVideoReady(true)} />
          <div className="row">
            <button type="button" className="button-primary is-small" onClick={capture} disabled={!videoReady}>
              {videoReady ? "지금 화면 찍기" : "카메라 준비 중"}
            </button>
            <button
              type="button"
              className="button-quiet is-small"
              onClick={() => {
                stop();
                setCamera("off");
              }}
            >
              카메라 끄기
            </button>
          </div>
        </div>
      ) : (
        <div className="row">
          <button type="button" className="button-quiet is-small" onClick={startCamera} disabled={camera === "starting"}>
            {camera === "starting" ? "카메라 여는 중" : "카메라로 찍기"}
          </button>
          <label className="button-quiet is-small file-button">
            사진 파일 고르기
            <input type="file" accept="image/*" onChange={(e) => pick(e.target.files?.[0])} />
          </label>
        </div>
      )}

      <div role="status" aria-live="polite">
        {camera === "denied" && (
          <p className="notice">
            카메라 사용이 허용되지 않았습니다. 브라우저 주소창의 자물쇠(사이트 설정)에서 카메라를 허용하면 다시 쓸 수 있습니다. 허용하지 않아도
            사진 파일을 고르거나 아래에 글로 남길 수 있습니다.
          </p>
        )}
        {camera === "unavailable" && (
          <p className="notice">카메라를 열지 못했습니다. 다른 앱이 카메라를 쓰고 있는지 확인하거나, 사진 파일 고르기 또는 글로 남기기를 이용해 주세요.</p>
        )}
        {camera === "unsupported" && (
          <p className="notice">이 브라우저에서는 카메라를 바로 열 수 없습니다. 사진 파일 고르기 또는 글로 남기기를 이용해 주세요.</p>
        )}
        {message && <p className="note">{message}</p>}
      </div>

      <label className="field">
        <span>사진 대신, 또는 사진과 함께 현장의 모습을 글로 남기기</span>
        <textarea
          value={altText}
          maxLength={LIMITS.alt}
          placeholder="예: 횡단보도 앞 점자블록 위에 전동 킥보드 두 대가 가로로 세워져 있음"
          onChange={(e) => onAltText(e.target.value)}
        />
      </label>
      <p className="note">사진을 찍기 어렵다면 글만 남겨도 같은 기록으로 인정합니다. 사진과 글은 이 기기에만 저장됩니다.</p>
    </div>
  );
}
