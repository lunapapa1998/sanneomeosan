import { TRAVEL_KINDS, type TravelKind } from "@/lib/travel";
import { fail, ok, serverReady, userOf } from "@/server/supabase";
import { createPost, listPosts, TravelError } from "@/server/travel";

/** 공개된 공동 콘텐츠를 읽는다. 익명 번호를 함께 보내면 내가 남긴 것(검수 대기 포함)도 같이 온다. */
export async function GET(request: Request) {
  if (!serverReady()) return fail("offline", 503);
  const kind = new URL(request.url).searchParams.get("kind");
  if (!kind || !TRAVEL_KINDS.includes(kind as TravelKind)) return fail("invalid", 400);
  try {
    const viewer = await userOf(request);
    return ok({ posts: await listPosts(kind as TravelKind, viewer) });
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
    return ok({ post: await createPost(user, form) });
  } catch (error) {
    return error instanceof TravelError ? fail(error.code, error.status) : fail("server", 500);
  }
}
