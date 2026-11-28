# 프롬프트 08: 두 번째 서버 이력의 원문 보존

## 이전 판에서 무엇이 왜 바뀌었나

- 07번 작업의 보고에서 AI가 "두 번째 서버 이력(`20261128031458_sanneomeosan_seven_day_media_retention`)의 SQL 원문을 받지 못해 저장소에 없다"고 미확인 사항으로 알렸다(DECISIONS C28).
- 기획자가 그 원문을 첨부해 건넸다. AI는 받은 그대로 `supabase/migrations/` 에 저장했고, 이미 적용된 이력이므로 실행하지 않았다.
- 코드와 화면은 바뀌지 않았다. 기록만 바뀌었다(`supabase/README.md`, DECISIONS C28, PROGRESS).

## 원문

(첨부: `20261128031458_sanneomeosan_seven_day_media_retention.sql`)

supabase/migrations/ 폴더에 보존하세요.
