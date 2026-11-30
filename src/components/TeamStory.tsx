import { BRAND } from "@/lib/brand";

/**
 * 선넘어선 이야기(14차). 첫 화면과 더보기가 함께 쓴다.
 * 기획자가 준 원고를 글자 그대로 싣는다. 내부 기획 용어나 개발 정보는 넣지 않는다.
 * 공식 연락수단은 확인된 것을 받으면 이 아래에 더한다(지어내지 않는다).
 */
export function TeamStory() {
  const s = BRAND.teamStory;
  return (
    <div className="team-story">
      {/* 17차: 소개 문구는 한 줄로, "선넘어선 이야기" 제목보다 작고 얇게(16차의 두 줄 머리글을 바꿈).
          아래의 얇은 선이 소개 문구와 본문을 가르는 것은 그대로다. */}
      <p className="team-story-head">{s.head}</p>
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
