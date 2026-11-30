"use client";

import { Component, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { useGame, type Quality } from "@/game/core/store";
import { getSpaceInfo, getSpaceModule, isSpaceId } from "@/game/spaces/registry";
import { EscapeFlow } from "@/features/escape/EscapeFlow";
import { Journey } from "@/features/journey/Journey";
import { TravelerPanel } from "@/features/traveler/TravelerPanel";
import { AlbumScreen } from "@/features/album/AlbumScreen";
import { isTravelKind, SharedScreen } from "@/features/shared/SharedScreen";
import { sharedContentOn } from "@/lib/travel";
import { resumeTarget, SeoulloFlow } from "@/features/seoullo/SeoulloFlow";
import { useJournal } from "@/lib/journal";
import { NAMSAN_SPACE_IDS } from "@/lib/traveler";
import { detectWebGL, isCoarsePointer, type WebGLStatus } from "@/lib/webgl";
import { EntryScreen } from "./EntryScreen";
import { Hud } from "./Hud";
import { SnapshotDialog, useSnap } from "./Snapshot";
import { SpaceMenu } from "./SpaceMenu";
import { TextTour } from "./TextTour";
import { WebGLFallback } from "./WebGLFallback";

// three.js는 브라우저에서만 동작하므로 서버 렌더링에서 제외한다.
const GameCanvas = dynamic(() => import("@/game/core/GameCanvas"), { ssr: false });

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
  /** 점검용: 주소에 ?space=이름 을 붙이면 입장 화면을 건너뛰고 그 공간에서 시작한다. */
  space: string | null;
  /** 점검용: ?open=escape|seoullo|journey 로 큰 화면을 바로 연다. */
  open: string | null;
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
      space: params.get("space"),
      open: params.get("open"),
    };
  }
  return cachedEnv;
}

export default function AppShell() {
  // 서버에서는 알 수 없는 값(WebGL 지원 여부, 주소 옵션)을 브라우저에서만 읽는다.
  const env = useSyncExternalStore<ClientEnv | null>(noopSubscribe, readClientEnv, () => null);
  const phase = useGame((s) => s.phase);
  const spaceId = useGame((s) => s.spaceId);
  const overlay = useGame((s) => s.overlay);
  const overlayArg = useGame((s) => s.overlayArg);
  const [textOverride, setTextOverride] = useState<boolean | null>(null);
  const [failure, setFailure] = useState<"lost" | "error" | null>(null);

  useEffect(() => {
    const game = useGame.getState();
    game.hydrate();
    useJournal.getState().hydrate();
    const client = readClientEnv();
    if (client.quality) game.setQuality(client.quality);
    // 터치가 기본인 기기에서는 처음부터 터치용 안내와 조이스틱을 보여 준다.
    if (isCoarsePointer()) game.setTouch(true);
    if (isSpaceId(client.space)) game.enterSpace(client.space);
    if (client.open === "escape" || client.open === "seoullo" || client.open === "journey" || client.open === "traveler") game.openOverlay(client.open);
    // 점검용: ?open=seoullo:region:huam, ?open=seoullo:essay:namsan-today 처럼 매거진의 한 화면을 바로 연다.
    if (client.open?.startsWith("seoullo:")) game.openOverlay("seoullo", client.open.slice(8));
    // 점검용(18차): ?open=escape:story 는 암전 장면을 건너뛰고 이야기부터, escape:companion 은 동반자 고르기부터 연다.
    if (client.open?.startsWith("escape:")) game.openOverlay("escape", client.open.slice(7));
    // 점검용: ?open=shared:forest 처럼 공동 콘텐츠 화면을 바로 연다.
    if (client.open?.startsWith("shared:") && isTravelKind(client.open.slice(7))) game.openOverlay("shared", client.open.slice(7));
    // 외부 신고 채널에 다녀온 뒤 다시 열렸다면, 쓰던 참여 기록 화면으로 바로 돌아간다.
    const resume = resumeTarget();
    if (resume) game.openOverlay("seoullo", resume);
  }, []);

  // 남산의 공간에 들어서면 다녀온 곳으로 적어 둔다(네 공간을 모두 다녀오면 열리는 장식에 쓴다).
  useEffect(() => {
    if (phase === "playing" && (NAMSAN_SPACE_IDS as readonly string[]).includes(spaceId)) useJournal.getState().markVisited(spaceId);
  }, [phase, spaceId]);

  if (!env) return <div className="stage" aria-busy="true" />;

  const can3D = env.webgl === "ok" && !failure;
  const textView = textOverride ?? env.textView;
  const space = getSpaceModule(spaceId);
  const info = getSpaceInfo(spaceId);

  // 남산탈출기·서울로·나의 서울로는 3D가 없어도 똑같이 쓸 수 있다.
  const bigScreen =
    overlay === "escape" ? (
      <EscapeFlow can3D={can3D} />
    ) : overlay === "seoullo" ? (
      <SeoulloFlow />
    ) : overlay === "journey" ? (
      <Journey />
    ) : overlay === "traveler" ? (
      <TravelerPanel />
    ) : overlay === "shared" && isTravelKind(overlayArg) && sharedContentOn() ? (
      <SharedScreen key={overlayArg} kind={overlayArg} />
    ) : overlay === "postbox" && sharedContentOn() ? (
      <SharedScreen key="postbox" kind="postcard" atPostbox />
    ) : overlay === "album" ? (
      <AlbumScreen />
    ) : null;

  if (textView || !can3D) {
    return (
      <>
        {bigScreen ??
          (textView ? (
            <TextTour
              onBack={can3D ? () => setTextOverride(false) : undefined}
              backLabel={phase === "playing" ? undefined : "3D 남산으로 가기"}
            />
          ) : (
            <WebGLFallback reason={failure ?? "unsupported"} onTextTour={() => setTextOverride(true)} />
          ))}
      </>
    );
  }

  return (
    <div className="stage">
      <CanvasBoundary onError={() => setFailure("error")}>
        <GameCanvas
          key={spaceId}
          space={space}
          spaceId={spaceId}
          lockQuality={env.quality !== null}
          onContextLost={() => setFailure("lost")}
        />
      </CanvasBoundary>
      {phase === "entry" && !overlay && <EntryScreen can3D={can3D} />}
      {phase === "playing" && !bigScreen && (
        <>
          <Hud space={info} SpaceOverlay={space.Overlay} onTextTour={() => setTextOverride(true)} onSnapshot={() => useSnap.getState().show()} />
          <SnapshotDialog place={info.name} />
        </>
      )}
      {overlay === "spaces" && <SpaceMenu can3D={can3D} />}
      {bigScreen}
    </div>
  );
}
