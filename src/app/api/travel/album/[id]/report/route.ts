import { fail, ok, serverReady, userOf, UUID } from "@/server/supabase";
import { reportCard } from "@/server/album";
import { TravelError } from "@/server/travel";

/** 공개된 새 엽서를 신고한다. 운영자가 관리자 화면에서 보고 내린다. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!serverReady()) return fail("offline", 503);
  const { id } = await params;
  if (!UUID.test(id)) return fail("invalid", 400);
  const user = await userOf(request);
  if (!user) return fail("auth", 401);
  try {
    const body = (await request.json().catch(() => ({}))) as { reason?: unknown };
    await reportCard(id, user, body);
    return ok({ reported: true });
  } catch (error) {
    return error instanceof TravelError ? fail(error.code, error.status) : fail("server", 500);
  }
}
