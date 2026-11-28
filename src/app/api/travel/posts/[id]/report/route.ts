import { fail, ok, serverReady, userOf, UUID } from "@/server/supabase";
import { reportPost, TravelError } from "@/server/travel";

/** 공개된 게시물을 신고한다. 관리자가 확인한다. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!serverReady()) return fail("offline", 503);
  const { id } = await params;
  if (!UUID.test(id)) return fail("invalid", 400);
  const user = await userOf(request);
  if (!user) return fail("auth", 401);
  try {
    const body = (await request.json().catch(() => ({}))) as { reason?: unknown };
    await reportPost(id, user, body);
    return ok({ reported: true });
  } catch (error) {
    return error instanceof TravelError ? fail(error.code, error.status) : fail("server", 500);
  }
}
