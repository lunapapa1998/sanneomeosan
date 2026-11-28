# 공통 서버(Supabase) 기록

- 프로젝트: sanneomeosan (`lrugxexfyaipwmnwjsdq`)
- `migrations/` 의 SQL은 **이미 서버에 적용된 이력**이다(2026-11-28, 기획자와 ChatGPT가 적용). 다시 실행하지 않는다.
- 구조를 바꿀 일이 생기면 새 파일을 더하고, 적용은 기획자의 확인을 받은 뒤에 한다.
- 앱이 쓰는 방식: 읽기·쓰기는 모두 `src/app/api/travel/` 의 서버 경로를 거친다. 브라우저는 표와 저장소에 직접 쓰지 못한다.
- 비밀 키(`SUPABASE_SECRET_KEY`)는 서버 환경 변수에만 둔다. 저장소에 넣지 않는다.
- 서버에 적용된 이력(기획자 확인, 2026-11-28):
  1. `20261128030539_sanneomeosan_shared_content_foundation` (이 폴더에 원문 보존)
  2. `20261128031458_sanneomeosan_seven_day_media_retention` (숲의 발견·사진 우체통의 보관 기간을 720시간에서 168시간으로. **원문을 받지 못해 이 폴더에 없다.** 내용을 지어내 넣지 않았다)
- 따라서 `migrations/` 의 첫 파일에 적힌 `interval '720 hours'` 는 지금의 서버와 다르다. 실제 서버는 168시간이다(`node scripts/verify-server.mjs` 가 확인한다).
