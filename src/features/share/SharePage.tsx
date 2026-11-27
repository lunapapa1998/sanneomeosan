import type { Metadata } from "next";
import { EXHIBITIONS, getRegion, placesOf } from "@/features/regions/content";
import { Ticket } from "@/features/seoullo/Ticket";
import { BRAND, shareRegionTitle } from "@/lib/brand";

/**
 * 서울路 건네기로 받은 링크의 화면.
 * 미리보기일 뿐이다. 이 화면을 열어도 초대장이 생기지 않고, 받은 사람의 지역이나 기획전이 열리지도 않는다.
 * 그래서 누구에게나 공개된 내용(지역 이름, 장소 이름과 한 줄 소개, 기획전의 시간표 제목)만 보여 주고,
 * 초대장으로 열리는 에디터의 글과 기획전의 장소는 싣지 않는다.
 * 기기에 저장된 기록을 읽지 않으므로 서버에서 그대로 만들어 둔다(공유 미리보기용 제목·설명·그림 포함).
 */
export type ShareId = "huam" | "namsan" | "journey";

const journey = EXHIBITIONS[0];

export function shareMetadata(id: ShareId): Metadata {
  const region = id === "journey" ? undefined : getRegion(id);
  const title = region ? shareRegionTitle(region.name) : journey.closing;
  const description = region ? BRAND.shareRegionLine : `${journey.label} ${journey.title}. ${journey.lead}`;
  return {
    title: `${title} | ${BRAND.seoullo}`,
    description,
    alternates: { canonical: `/share/${id}` },
    openGraph: {
      type: "website",
      siteName: BRAND.service,
      locale: "ko_KR",
      url: `/share/${id}`,
      title,
      description,
      images: [{ url: "/og/namsan.jpg", width: 1200, height: 630, alt: "노을 속 남산을 오르는 케이블카" }],
    },
    twitter: { card: "summary_large_image", title, description, images: ["/og/namsan.jpg"] },
  };
}

function Doors() {
  return (
    <div className="flow-actions">
      {/* 첫 화면은 주소의 옵션을 처음 열릴 때 한 번만 읽는다. 그래서 화면만 바꾸는 이동이 아니라 새로 여는 링크를 쓴다. */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a className="button-primary" href="/?open=seoullo">
        {BRAND.seoullo} 알아보기
      </a>
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a className="button-quiet" href="/">
        {BRAND.world} 걷기
      </a>
    </div>
  );
}

export function SharePage({ id }: { id: ShareId }) {
  const region = id === "journey" ? undefined : getRegion(id);

  return (
    <main className="page is-share">
      <div className="page-inner">
        <p className="page-brand">{BRAND.service}</p>
        <h1 className="share-received">{BRAND.received}</h1>

        {region ? (
          <>
            <p className="share-line">
              <strong>{shareRegionTitle(region.name)}</strong>
              {BRAND.shareRegionLine}
            </p>
            <Ticket region={region} label={`${BRAND.invitation} 미리보기: ${region.name}`}>
              <p className="ticket-preview">미리보기입니다. 초대장은 건네받을 수 없고, 직접 받습니다.</p>
            </Ticket>

            <section className="mag-section" aria-labelledby="share-places">
              <h2 id="share-places">이 초대장이 여는 곳</h2>
              <ul className="share-places">
                {placesOf(region).map((p) => (
                  <li key={p.id}>
                    <span className="toc-name">{p.name}</span>
                    <span className="toc-summary">{p.summary ?? "소개 글을 준비하고 있습니다."}</span>
                  </li>
                ))}
              </ul>
            </section>
          </>
        ) : (
          <>
            <p className="share-line">
              <strong>{journey.closing}</strong>
              {journey.lead}
            </p>
            <div className="journey-entry">
              <p className="journey-label">{journey.label}</p>
              <p className="journey-entry-title">{journey.title}</p>
            </div>

            <section className="mag-section" aria-labelledby="share-times">
              <h2 id="share-times">하루의 네 장면</h2>
              <ol className="share-times">
                {journey.stops.map((s) => (
                  <li key={s.time}>
                    <span className="journal-time">{s.time}</span>
                    <span>{s.theme}</span>
                  </li>
                ))}
              </ol>
              <p className="note">표시된 시간은 에디터가 추천하는 여행 일정이며, 실제 영업시간을 뜻하지 않습니다. 네 장면이 어디인지는 기획전 안에서 열립니다.</p>
            </section>
          </>
        )}

        <section className="mag-section" aria-labelledby="share-how">
          <h2 id="share-how">{BRAND.invitation}은 직접 받습니다</h2>
          <p>
            {region
              ? "이 화면은 미리보기입니다. 건네받은 링크로는 초대장이 생기지 않고, 에디터의 이야기도 열리지 않습니다."
              : "이 화면은 미리보기입니다. 이 기획전은 후암동과 남산의 초대장을 모두 받은 사람에게 열리며, 건네받은 링크로는 열리지 않습니다."}{" "}
            초대장은 서울의 길에서 직접 발견한 것을 기록한 사람이 자기 기기에서 받습니다.
          </p>
          <p className="share-copy">{BRAND.beforeCopy}</p>
          <Doors />
        </section>

        {!region && <p className="credit">{journey.credit}</p>}
        <p className="campaign">{BRAND.campaignCopy}</p>
      </div>
    </main>
  );
}
