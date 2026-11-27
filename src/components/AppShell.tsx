"use client";

import { Component, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { useGame, type Quality } from "@/game/core/store";
import { getSpaceInfo, getSpaceModule } from "@/game/spaces/registry";
import { detectWebGL, isCoarsePointer, type WebGLStatus } from "@/lib/webgl";
import { EntryScreen } from "./EntryScreen";
import { Hud } from "./Hud";
import { TextTour } from "./TextTour";
import { WebGLFallback } from "./WebGLFallback";

// three.js는 브라우저에서만 동작하므로 서버 렌더링에서 제외한다.
const GameCanvas = dynamic(() => import("@/game/core/GameCanvas"), { ssr: false });

const SPACE_ID = "dullegil" as const;

class CanvasBoundary extends Component<{ onError: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

const noopSubscribe = () => () => {};

interface ClientEnv {
  webgl: Exclude<WebGLStatus, "checking">;
  textView: boolean;
  quality: Quality | null;
}
let cachedEnv: ClientEnv | null = null;
function readClientEnv(): ClientEnv {
  if (!cachedEnv) {
    const params = new URLSearchParams(window.location.search);
    const q = params.get("quality");
    cachedEnv = {
      webgl: detectWebGL(),
      textView: params.get("view") === "text",
      quality: q === "high" || q === "low" ? q : null,
    };
  }
  return cachedEnv;
}

export default function AppShell() {
  // 서버에서는 알 수 없는 값(WebGL 지원 여부, 주소 옵션)을 브라우저에서만 읽는다.
  const env = useSyncExternalStore<ClientEnv | null>(noopSubscribe, readClientEnv, () => null);
  const phase = useGame((s) => s.phase);
  const [textOverride, setTextOverride] = useState<boolean | null>(null);
  const [failure, setFailure] = useState<"lost" | "error" | null>(null);

  useEffect(() => {
    const game = useGame.getState();
    game.hydrate();
    const fixed = readClientEnv().quality;
    if (fixed) game.setQuality(fixed);
    // 터치가 기본인 기기에서는 처음부터 터치용 안내와 조이스틱을 보여 준다.
    if (isCoarsePointer()) game.setTouch(true);
  }, []);

  if (!env) return <div className="stage" aria-busy="true" />;

  const space = getSpaceModule(SPACE_ID);
  const info = getSpaceInfo(SPACE_ID);
  const textView = textOverride ?? env.textView;
  const canRender3D = env.webgl === "ok" && !failure && !!space;

  if (textView) {
    return (
      <TextTour
        onBack={canRender3D ? () => setTextOverride(false) : undefined}
        backLabel={phase === "playing" ? undefined : "3D 남산으로 가기"}
      />
    );
  }
  if (!canRender3D || !space) {
    return <WebGLFallback reason={failure ?? "unsupported"} onTextTour={() => setTextOverride(true)} />;
  }

  return (
    <div className="stage">
      <CanvasBoundary onError={() => setFailure("error")}>
        <GameCanvas space={space} lockQuality={env.quality !== null} onContextLost={() => setFailure("lost")} />
      </CanvasBoundary>
      {phase === "entry" ? <EntryScreen ready /> : <Hud space={info} onTextTour={() => setTextOverride(true)} />}
    </div>
  );
}
