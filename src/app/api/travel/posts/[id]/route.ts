import { fail, isAdmin, ok, serverReady, userOf, UUID } from "@/server/supabase";
import { deletePost, TravelError } from "@/server/travel";

/** 내가 남긴 것을 지운다(관리자는 무엇이든). 연결된 사진과 소리 파일도 함께 지운다. */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!serverReady()) return fail("offline", 503);
  const { id } = await params;
  if (!UUID.test(id)) return fail("invalid", 400);
  const user = await userOf(request);
  if (!user) return fail("auth", 401);
  try {
    await deletePost(id, user, await isAdmin(user));
    return ok({ deleted: true });
  } catch (error) {
    return error instanceof TravelError ? fail(error.code, error.status) : fail("server", 500);
  }
}
