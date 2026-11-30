import { fail, isAdmin, ok, serverReady, userOf } from "@/server/supabase";
import { adminAlbumOverview } from "@/server/album";
import { adminOverview, TravelError } from "@/server/travel";

/** 관리자 화면의 내용. 관리자 표에 올라 있는 사람에게만 준다. */
export async function GET(request: Request) {
  if (!serverReady()) return fail("offline", 503);
  const user = await userOf(request);
  if (!user) return fail("auth", 401);
  if (!(await isAdmin(user))) return fail("forbidden", 403);
  try {
    // 18차 후속: 새 엽서(사진첩)의 신고·공개 중·내린 것. 표가 아직 없으면 null(관리자 화면이 그 사실을 알린다).
    const [overview, album] = await Promise.all([adminOverview(), adminAlbumOverview()]);
    return ok({ ...overview, album });
  } catch (error) {
    return error instanceof TravelError ? fail(error.code, error.status) : fail("server", 500);
  }
}
