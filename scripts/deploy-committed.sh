#!/usr/bin/env bash
# 커밋된 상태(HEAD)만 Vercel 운영 주소로 배포한다.
# 작업 중인 파일이 섞여 올라가 빌드가 깨지는 일을 막기 위해, 커밋을 임시 폴더에 꺼내서 그것만 올린다.
# 사용: bash scripts/deploy-committed.sh   (먼저 `npx vercel login` 으로 로그인되어 있어야 한다)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
OUT="$TMP/sanneomeosan"

cleanup() {
  git -C "$ROOT" worktree remove --force "$OUT" >/dev/null 2>&1 || true
  git -C "$ROOT" worktree prune >/dev/null 2>&1 || true
  rm -rf "$TMP"
}
trap cleanup EXIT

git -C "$ROOT" worktree add -q "$OUT" HEAD
cp -r "$ROOT/.vercel" "$OUT/.vercel"
echo "배포하는 커밋: $(git -C "$ROOT" log --oneline -1)"
(cd "$OUT" && npx --yes vercel@latest deploy --prod --yes)
