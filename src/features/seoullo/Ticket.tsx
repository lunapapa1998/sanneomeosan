import type { CSSProperties, ReactNode } from "react";
import { toneOf, type Region } from "@/features/regions/content";
import { BRAND } from "@/lib/brand";
import { BRAND_ASSETS } from "@/lib/brandAssets";

/**
 * 서울路의 초대장 티켓(확정 B안: 컬러 컬렉션).
 * 지역마다 색이 다르고(후암동 하늘색, 남산 진녹색), 바탕은 공통 아이보리, 글자는 흰색이다.
 * 가운데 절취선을 사이에 두고 색이 있는 본권과 아이보리 색 부권으로 나뉜다.
 *
 * 로고(산 도형과 손글씨풍 글자)는 기획자가 확정한 원본 파일만 쓴다. 파일이 아직 없으면 그 자리를 비워 두고
 * 글자만 보여 준다. 코드나 다른 글꼴로 로고를 흉내 내지 않는다.
 * 서버 화면(건네받은 링크)에서도 쓰므로 상태나 브라우저 기능을 쓰지 않는다.
 */
export function Ticket({ region, children, label }: { region: Region | undefined; children?: ReactNode; label?: string }) {
  const { tone, ink } = toneOf(region);
  return (
    <article className="ticket" style={{ "--tone": tone, "--tone-ink": ink } as CSSProperties} aria-label={label ?? `${BRAND.invitation}: ${region?.name ?? ""}`}>
      <div className="ticket-main">
        {BRAND_ASSETS.ticketMark && (
          // 확정 로고 원본을 그대로 보여 준다.
          // eslint-disable-next-line @next/next/no-img-element
          <img className="ticket-mark" src={BRAND_ASSETS.ticketMark} alt="" />
        )}
        <p className="ticket-word">{BRAND.invitation}</p>
        <p className="ticket-title">{region?.title}</p>
      </div>
      <div className="ticket-stub">
        <p className="ticket-vol">{region?.volume}</p>
        <p className="ticket-name">{region?.name}</p>
        {children}
      </div>
    </article>
  );
}
