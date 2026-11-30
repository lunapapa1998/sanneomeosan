import { BRAND } from "@/lib/brand";

/**
 * 선넘어선 이야기(14차). 첫 화면과 더보기가 함께 쓴다.
 * 기획자가 준 원고를 글자 그대로 싣는다. 내부 기획 용어나 개발 정보는 넣지 않는다.
 * 공식 연락수단은 확인된 것을 받으면 이 아래에 더한다(지어내지 않는다).
 */
export function TeamStory() {
  const s = BRAND.teamStory;
  // "일상에서 발견한 이야기를 / 콘텐츠로 만드는 창작집단": 원고의 문장은 그대로 두고 줄만 나눈다.
  const cut = s.head.indexOf("이야기를") + "이야기를".length;
  const headLines = [s.head.slice(0, cut), s.head.slice(cut).trim()];
  return (
    <div className="team-story">
      {/* 16차: 소개 문구는 본문과 떨어진 독립된 머리글이다. 본문보다 한 단계 크게, 의도적으로 두 줄로 나눈다.
          아래의 얇은 선이 머리글과 본문을 가른다(테두리나 바탕색은 쓰지 않는다). */}
      <p className="team-story-head">
        {headLines[0]}{" "}
        <br />
        {headLines[1]}
      </p>
      <p>{s.team}</p>
      {/* 15차: 굵은 글씨로 강조하지 않고 소개 글처럼 차분하게 적는다(문장은 원고 그대로). */}
      <p>
        {s.plannerLead}
        {s.plannerStrong}
      </p>
      <p>{s.background}</p>
      <p>{s.wish}</p>
      {/* 글꼴의 출처 표시(서울특별시가 배포한 서체의 이용 조건). */}
      <p className="team-story-credit">제목 글꼴: 서울알림체(서울특별시)</p>
    </div>
  );
}
