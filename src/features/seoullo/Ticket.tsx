import type { CSSProperties, ReactNode } from "react";
import { toneOf, type Region } from "@/features/regions/content";
import { BRAND } from "@/lib/brand";
import { BRAND_ASSETS } from "@/lib/brandAssets";

/**
 * 서울路의 초대장 티켓(확정 B안: 컬러 컬렉션).
 * 아이보리 바탕에 진녹색 테두리, 양옆의 반달 홈, 가운데 절취선. 왼쪽에는 지역 색의 산 모양 배지(후암동 하늘색, 남산 진녹색),
 * 오른쪽에는 VOL과 지역 이름. 받은 날 같은 개인 정보는 티켓 아래에 따로 적어 티켓의 모양을 건드리지 않는다.
 *
 * 로고(산 도형과 손글씨풍 글자)는 기획자가 확정한 원본 파일만 쓴다. 파일이 아직 없으면 그 자리를 비워 두고
 * 글자만 보여 준다. 코드나 다른 글꼴로 로고를 흉내 내지 않는다.
 * 서버 화면(건네받은 링크)에서도 쓰므로 상태나 브라우저 기능을 쓰지 않는다.
 */
export function Ticket({ region, children, label }: { region: Region | undefined; children?: ReactNode; label?: string }) {
  const { tone, ink } = toneOf(region);
  const mark = region ? BRAND_ASSETS.ticketMarks[region.id] : undefined;
  return (
    <article className="ticket-wrap" aria-label={label ?? `${BRAND.invitation}: ${region?.name ?? ""}`}>
      <div className="ticket" style={{ "--tone": tone, "--tone-ink": ink } as CSSProperties}>
        <div className="ticket-main">
          {mark ? (
            // 확정 티켓 시안(B안)의 산 모양 배지를 그대로 쓴다.
            // eslint-disable-next-line @next/next/no-img-element
            <img className="ticket-mark" src={mark} alt={BRAND.invitation} />
          ) : (
            <p className="ticket-word">{BRAND.invitation}</p>
          )}
        </div>
        <div className="ticket-stub">
          <p className="ticket-vol">{region?.volume.replace(" ", "")}</p>
          <p className="ticket-name">{region?.name}</p>
        </div>
      </div>
      {children}
    </article>
  );
}
