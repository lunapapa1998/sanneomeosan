import { SHARED_KINDS, type SharedKind } from "@/lib/travel";
import { fail, ok, serverReady, userOf } from "@/server/supabase";
import { listPostcards } from "@/server/album";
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
    const posts = await listPosts(kind as SharedKind, viewer);
    if (kind !== "postcard") return ok({ posts });
    // 18차 후속: 사진 우체통에는 예전 엽서(실물 사진, 관리자 승인)와 새 엽서(사진첩의 사진을 우체통에 넣은 것)가 함께 걸린다.
    // 새 엽서를 읽지 못해도(표가 아직 없는 등) 예전 엽서는 그대로 보여 준다. 최근 것부터.
    const cards = await listPostcards(viewer).catch(() => []);
    const merged = [...cards, ...posts].sort((a, b) => (b.createdAt ?? b.createdOn).localeCompare(a.createdAt ?? a.createdOn));
    return ok({ posts: merged });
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
