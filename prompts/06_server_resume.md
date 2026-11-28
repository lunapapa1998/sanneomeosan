# 프롬프트 06: 서버 준비 완료 뒤의 재개 지시 (5차 C·D단계)

## 이전 판에서 무엇이 왜 바뀌었나

- 5차 지시(`05_final_service_completion.md`)의 C·D단계는 전용 Supabase 프로젝트가 없어 멈춰 있었다. 기획자가 프로젝트를 만들고, ChatGPT가 표·저장소·권한을 서버에 직접 적용한 뒤 이 지시로 재개했다.
- 달라진 조건: 서버 구조는 **이미 적용된 것**이라 다시 실행하거나 재설계하지 않는다. 브라우저의 직접 쓰기가 막혀 있으므로 모든 쓰기는 인증된 서버 경로를 거친다.
- 함께 온 SQL 파일은 `supabase/migrations/20261128030539_sanneomeosan_shared_content_foundation.sql` 에 그대로 보존했다.
- 중간에 받은 짧은 지시: "해당 작업을 저장해주세요. 잠시 후 작업을 이어가겠습니다." (저장할 변경이 없음을 확인하고 이어갈 지점을 알림)

## 원문

Supabase 외부 의존성이 해결되었습니다. ChatGPT가 실제 서버에 접속하여 데이터베이스 및 보안 기반 구축을 완료했습니다.

프로젝트: sanneomeosan
Project ID: lrugxexfyaipwmnwjsdq
Project URL: https://lrugxexfyaipwmnwjsdq.supabase.co
Publishable Key: (공개 키. 저장소에는 적지 않고 `.env.local` 과 Vercel 환경 변수에 둠)

익명 로그인 활성화 및 Realtime의 Allow public access 비활성화도 기획자가 완료했습니다.

**서버 구축 완료 사항**
- travel_posts: 공동 콘텐츠 4종 통합 테이블
- travel_reports: 신고 관리
- travel_admins: 관리자 권한
- travel-media: 비공개 미디어 저장소
- RLS 및 실시간 접속 권한 정책
- 숲의 발견·사진 우체통 30일 만료 정책
- 책갈피·자물쇠 장기 보존 정책

첨부 SQL은 이미 적용된 마이그레이션입니다. 중복 실행하거나 기존 서버 구조를 재설계하지 마세요. 저장소에는 마이그레이션 이력을 보존하세요.

docs/PROGRESS.md와 5차 FINAL 지시서를 기준으로 중단 지점부터 재개하세요.

1. 올바른 Supabase 프로젝트 연결 및 익명 인증 검증
2. Presence·Broadcast 기반 실제 동시접속 구현
3. 공동 콘텐츠 4종 구현
4. 관리자 검수·승인·신고·삭제 기능
5. 미디어 서버 검증 및 안전한 접근 권한
6. 30일 만료 게시물과 연결 파일 자동 삭제 및 실패 재처리
7. Vercel 연결, 보안 검증, 실제 서비스 배포

현재 저장소의 직접 쓰기는 차단되어 있으므로 인증된 서버 API를 통해 처리하세요. 비밀 키는 클라이언트나 GitHub에 노출하지 마세요. 공개 조회에는 필요한 필드만 제공하세요.

기존 토큰 절약 원칙과 디자인 완성도 기준을 유지합니다. 이미 완료한 A·B단계를 반복하지 말고 외부 사진 자료 없이 가능한 작업부터 진행하세요.

단계별 커밋과 PROGRESS.md 기록을 유지하고, 실제 작업을 막는 외부 의존성이 있을 때만 요청하세요.
