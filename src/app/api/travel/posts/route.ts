import { SHARED_KINDS, type SharedKind } from "@/lib/travel";
import { fail, ok, serverReady, userOf } from "@/server/supabase";
import { createPost, listPosts, TravelError } from "@/server/travel";

/**
 * 공개된 공동 콘텐츠를 읽는다. 익명 번호를 함께 보내면 내가 남긴 것(검수 대기 포함)도 같이 온다.
 * 17차 검토: 의견(feedback)은 공개 종류가 아니라 받지 않는다(400). 의견은 관리자 화면(/api/travel/admin)에서만 읽힌다.
 */
export async function GET(request: Request) {
  if (!serverReady()) return fail("offline", 503);
  const kind = new URL(request.url).searchParams.get("kind");
  if (!kind || !SHARED_KINDS.includes(kind as SharedKind)) return fail("invalid", 400);
  try {
    const viewer = await userOf(request);
    return ok({ posts: await listPosts(kind as SharedKind, viewer) });
  } catch (error) {
    return error instanceof TravelError ? fail(error.code, error.status) : fail("server", 500);
  }
}

/** 새로 건넨다. 익명 번호가 확인된 여행자만 쓸 수 있고, 검수 대기로 저장된다. */
export async function POST(request: Request) {
  if (!serverReady()) return fail("offline", 503);
  const user = await userOf(request);
  if (!user) return fail("auth", 401);
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("invalid", 400);
  }
  try {
    const post = await createPost(user, form);
    // 17차 검토: 의견은 보낸 사람에게도 내용을 되돌려 주지 않는다(받았다는 것과 번호만).
    return ok({ post: post.kind === "feedback" ? { id: post.id, kind: post.kind, status: post.status } : post });
  } catch (error) {
    return error instanceof TravelError ? fail(error.code, error.status) : fail("server", 500);
  }
}
