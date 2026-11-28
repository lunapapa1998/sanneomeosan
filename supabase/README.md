# 공통 서버(Supabase) 기록

- 프로젝트: sanneomeosan (`lrugxexfyaipwmnwjsdq`)
- `migrations/` 의 SQL은 **이미 서버에 적용된 이력**이다(2026-11-28, 기획자와 ChatGPT가 적용). 다시 실행하지 않는다.
- 구조를 바꿀 일이 생기면 새 파일을 더하고, 적용은 기획자의 확인을 받은 뒤에 한다.
- 앱이 쓰는 방식: 읽기·쓰기는 모두 `src/app/api/travel/` 의 서버 경로를 거친다. 브라우저는 표와 저장소에 직접 쓰지 못한다.
- 비밀 키(`SUPABASE_SECRET_KEY`)는 서버 환경 변수에만 둔다. 저장소에 넣지 않는다.
