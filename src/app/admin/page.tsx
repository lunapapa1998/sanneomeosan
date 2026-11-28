import type { Metadata } from "next";
import { AdminScreen } from "@/features/admin/AdminScreen";

// 기획자가 공동 콘텐츠를 검수하는 화면. 검색에 나오지 않게 하고, 내용은 관리자 로그인 뒤에 서버가 내어 준다.
export const metadata: Metadata = { title: "산넘어산 관리", robots: { index: false, follow: false } };

export default function Page() {
  return <AdminScreen />;
}
