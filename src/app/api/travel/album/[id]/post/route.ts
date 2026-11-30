import { fail, ok, serverReady, userOf, UUID } from "@/server/supabase";
import { postCard, unpostCard } from "@/server/album";
import { TravelError } from "@/server/travel";

/** 우체통에 엽서로 넣는다(본인의 사진만). 운영자의 사전 승인 없이 바로 공개된다. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!serverReady()) return fail("offline", 503);
  const { id } = await params;
  if (!UUID.test(id)) return fail("invalid", 400);
  const user = await userOf(request);
  if (!user) return fail("auth", 401);
  try {
    const body = (await request.json().catch(() => ({}))) as { message?: unknown; nickname?: unknown };
    return ok({ photo: await postCard(id, user, body) });
  } catch (error) {
    return error instanceof TravelError ? fail(error.code, error.status) : fail("server", 500);
  }
}

/** 엽서의 공개를 취소한다. 사진은 사진첩에 남는다. */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!serverReady()) return fail("offline", 503);
  const { id } = await params;
  if (!UUID.test(id)) return fail("invalid", 400);
  const user = await userOf(request);
  if (!user) return fail("auth", 401);
  try {
    return ok({ photo: await unpostCard(id, user) });
  } catch (error) {
    return error instanceof TravelError ? fail(error.code, error.status) : fail("server", 500);
  }
}
