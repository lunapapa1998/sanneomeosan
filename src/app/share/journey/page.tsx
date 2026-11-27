import { SharePage, shareMetadata } from "@/features/share/SharePage";

// 서울路 건네기로 받은 링크의 화면. 주소마다 공유 미리보기(제목, 설명, 그림)가 다르다.
export const metadata = shareMetadata("journey");

export default function Page() {
  return <SharePage id="journey" />;
}
