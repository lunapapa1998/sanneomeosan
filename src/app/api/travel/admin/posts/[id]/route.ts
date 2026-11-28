import { fail, isAdmin, ok, serverReady, userOf, UUID } from "@/server/supabase";
import { adminAct, TravelError } from "@/server/travel";

/** 검수: 공개 승인(approve), 공개 중단(hide), 삭제(delete), 신고만 닫기(dismiss). */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!serverReady()) return fail("offline", 503);
  const { id } = await params;
  if (!UUID.test(id)) return fail("invalid", 400);
  const user = await userOf(request);
  if (!user) return fail("auth", 401);
  if (!(await isAdmin(user))) return fail("forbidden", 403);
  try {
    const body = (await request.json().catch(() => ({}))) as { action?: unknown };
    await adminAct(id, typeof body.action === "string" ? body.action : "");
    return ok({ done: true });
  } catch (error) {
    return error instanceof TravelError ? fail(error.code, error.status) : fail("server", 500);
  }
}
