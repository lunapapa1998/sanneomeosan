import { fail, isAdmin, ok, serverReady, userOf, UUID } from "@/server/supabase";
import { deleteAlbumPhoto } from "@/server/album";
import { TravelError } from "@/server/travel";

/** 사진첩의 사진을 지운다(본인, 또는 관리자). 엽서로 넣은 사진이면 공개 전시에서도 함께 내려간다. */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!serverReady()) return fail("offline", 503);
  const { id } = await params;
  if (!UUID.test(id)) return fail("invalid", 400);
  const user = await userOf(request);
  if (!user) return fail("auth", 401);
  try {
    await deleteAlbumPhoto(id, user, await isAdmin(user));
    return ok({ deleted: true });
  } catch (error) {
    return error instanceof TravelError ? fail(error.code, error.status) : fail("server", 500);
  }
}
