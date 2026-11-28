import { fail, isAdmin, ok, serverReady, userOf } from "@/server/supabase";
import { cleanup, TravelError } from "@/server/travel";

/** 관리자가 만료 정리를 지금 바로 돌린다(실패한 것의 재처리 포함). */
export async function POST(request: Request) {
  if (!serverReady()) return fail("offline", 503);
  const user = await userOf(request);
  if (!user) return fail("auth", 401);
  if (!(await isAdmin(user))) return fail("forbidden", 403);
  try {
    return ok(await cleanup());
  } catch (error) {
    return error instanceof TravelError ? fail(error.code, error.status) : fail("server", 500);
  }
}
