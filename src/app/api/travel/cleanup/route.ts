import { timingSafeEqual } from "node:crypto";
import { fail, ok, serverReady, UUID } from "@/server/supabase";
import { cleanupAlbum } from "@/server/album";
import { cleanup, TravelError } from "@/server/travel";

/**
 * 예약 작업(Vercel Cron, 하루 한 번)이 부르는 만료 정리.
 * 보관 기간(7일)이 지난 게시물과 연결된 사진·썸네일·소리 파일을 함께 지우고, 지난번에 실패한 것을 다시 시도한다.
 * 예약 작업만 아는 비밀 값(CRON_SECRET)이 맞아야 실행된다.
 */
export async function GET(request: Request) {
  if (!serverReady()) return fail("offline", 503);
  const secret = process.env.CRON_SECRET ?? "";
  const given = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  if (!secret || given.length !== expected.length || !timingSafeEqual(Buffer.from(given), Buffer.from(expected))) return fail("forbidden", 403);
  try {
    // 검증용: 시험 게시물 하나만, 정해 준 시각을 기준으로 정리해 본다. 게시물 번호 없이는 시각을 바꿀 수 없다.
    const url = new URL(request.url);
    const only = url.searchParams.get("only");
    const asOf = url.searchParams.get("asOf");
    if (only && asOf) {
      const when = new Date(asOf);
      if (!UUID.test(only) || Number.isNaN(when.getTime())) return fail("invalid", 400);
      return ok(await cleanup({ only, asOf: when }));
    }
    // 18차 후속: 사진첩은 올리다 멈춘 줄만 지운다(사진은 시간이 지나도 지우지 않는다).
    const [posts, album] = await Promise.all([cleanup(), cleanupAlbum()]);
    return ok({ ...posts, album });
  } catch (error) {
    return error instanceof TravelError ? fail(error.code, error.status) : fail("server", 500);
  }
}
