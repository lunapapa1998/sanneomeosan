"use client";

import { useSyncExternalStore } from "react";

/**
 * 이 기기의 날짜와 시각(16차). 네 공간의 왼쪽 위에 "11월 30일 월요일 · 14:30" 꼴로 보인다.
 * 24시간제이고, 분이 바뀔 때마다 다시 읽으므로 자정이 지나면 날짜와 요일도 함께 바뀐다.
 * 실제 시각은 가상 공간의 조명·시간대·날씨와 상관없다. 시계에 맞춰 3D 환경을 바꾸지 않는다.
 */
export function clockLabel(now = new Date()): string {
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return `${now.getMonth() + 1}월 ${now.getDate()}일 ${"일월화수목금토"[now.getDay()]}요일 · ${hh}:${mm}`;
}

/** 분이 바뀌는 순간마다 알린다. 다음 분의 경계까지 기다린 뒤 다시 잰다(쌓이는 오차가 없게). */
function subscribeMinute(onChange: () => void): () => void {
  let timer: ReturnType<typeof setTimeout>;
  const schedule = () => {
    const now = Date.now();
    timer = setTimeout(() => {
      onChange();
      schedule();
    }, 60_000 - (now % 60_000) + 50);
  };
  schedule();
  // 탭을 오래 가려 두었다가 돌아오면 타이머가 늦을 수 있어, 보이게 될 때 한 번 더 읽는다.
  const onVisible = () => {
    if (document.visibilityState === "visible") onChange();
  };
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

/** 서버가 미리 그린 화면에는 비워 두고, 기기에서 뜬 뒤에 채운다. */
export function useClockLabel(): string {
  return useSyncExternalStore(subscribeMinute, () => clockLabel(), () => "");
}
