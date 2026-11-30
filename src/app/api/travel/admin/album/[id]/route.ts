import { fail, isAdmin, ok, serverReady, userOf, UUID } from "@/server/supabase";
import { adminAlbumAct } from "@/server/album";
import { TravelError } from "@/server/travel";

/** 새 엽서의 사후 조치: 공개 내리기(hide), 신고만 닫기(dismiss), 사진까지 지우기(delete). 관리자만. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!serverReady()) return fail("offline", 503);
  const { id } = await params;
  if (!UUID.test(id)) return fail("invalid", 400);
  const user = await userOf(request);
  if (!user) return fail("auth", 401);
  if (!(await isAdmin(user))) return fail("forbidden", 403);
  try {
    const body = (await request.json().catch(() => ({}))) as { action?: unknown };
    await adminAlbumAct(id, typeof body.action === "string" ? body.action : "");
    return ok({ done: true });
  } catch (error) {
    return error instanceof TravelError ? fail(error.code, error.status) : fail("server", 500);
  }
}
