import type { CSSProperties, ReactNode } from "react";
import { BRAND_GREEN, toneOf, type Region } from "@/features/regions/content";
import { BRAND, walkInfo } from "@/lib/brand";
import type { Stamp } from "@/lib/journal";

export function stampDay(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * 서울로 스탬프 티켓. 내가 받은 스탬프를 간직하는 개인 수집품이다.
 * 누군가에게 보내거나 받는 것이 아니고, 무엇을 여는 열쇠도 아니다(지역은 스탬프 자체로 열린다).
 *
 * 모양은 확정 B안 티켓을 그대로 쓴다: 아이보리 바탕에 진녹색 테두리, 양옆의 반달 홈, 가운데 절취선, 오른쪽에 VOL과 지역 이름.
 * 왼쪽에는 지역 색의 둥근 도장이 찍힌다. 스탬프를 받기 전에는 도장 자리가 비어 있다.
 *
 * 예전 티켓의 산 모양 배지 그림에는 "초대장"과 한자가 적혀 있어 쓰지 않는다(파일은 public/brand/ 에 그대로 있다).
 * 도장은 지역 이름과 날짜만 적은 단순한 원이며, 브랜드 로고를 흉내 낸 것이 아니다. 기획자의 도장 그림이 오면 바꾼다.
 */
export function Ticket({ region, stamp, children, label }: { region: Region | undefined; stamp?: Stamp | null; children?: ReactNode; label?: string }) {
  const { tone, ink } = toneOf(region);
  // 도장의 작은 글씨까지 또렷하도록, 밝은 지역 색 위에서는 로고의 녹색보다 한 단계 짙은 녹색을 쓴다.
  const stampInk = ink === BRAND_GREEN ? "#22382D" : ink;
  const name = region?.name ?? "";
  return (
    <article className="ticket-wrap" aria-label={label ?? (stamp ? `${name} 스탬프 티켓` : `${name} 스탬프 자리, 아직 비어 있음`)}>
      <div className={`ticket${stamp ? "" : " is-empty"}`} style={{ "--tone": tone, "--tone-ink": ink, "--stamp-ink": stampInk } as CSSProperties}>
        <div className="ticket-main">
          <p className="ticket-word">{BRAND.seoullo}</p>
          {stamp ? (
            <p className="stamp-mark">
              <span className="stamp-mark-name">{name}</span>
              <span className="stamp-mark-day">{stampDay(stamp.acquiredAt)}</span>
            </p>
          ) : (
            <p className="stamp-mark is-blank" aria-hidden="true" />
          )}
        </div>
        <div className="ticket-stub">
          <p className="ticket-vol">{region?.volume.replace(" ", "")}</p>
          <p className="ticket-name">{name}</p>
        </div>
      </div>
      {children}
    </article>
  );
}

/** 스탬프 티켓과 그 아래의 기록: 받은 날, 발견 유형, 발견한 곳. 참여 기록이라는 안내를 함께 적는다. */
export function StampTicket({ region, stamp }: { region: Region | undefined; stamp: Stamp }) {
  const walk = walkInfo(stamp.walk);
  return (
    <Ticket region={region} stamp={stamp}>
      <dl className="ticket-facts">
        <div>
          <dt>받은 날</dt>
          <dd>{stampDay(stamp.acquiredAt)}</dd>
        </div>
        <div>
          <dt>발견 유형</dt>
          <dd>{walk ? `${walk.number} ${walk.name}` : "기록"}</dd>
        </div>
        {stamp.district && (
          <div>
            <dt>발견한 곳</dt>
            <dd>{stamp.district}</dd>
          </div>
        )}
      </dl>
      {/* 스탬프의 뜻은 기획자의 확정 문장을 그대로 적는다. 다녀왔다는 인증이 아니라는 안내를 바로 뒤에 붙인다. */}
      <p className="ticket-preview">
        {BRAND.stampMeaning} 이 지역에 다녀왔다는 인증은 아닙니다.
      </p>
    </Ticket>
  );
}
