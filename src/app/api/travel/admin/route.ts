import { fail, isAdmin, ok, serverReady, userOf } from "@/server/supabase";
import { adminOverview, TravelError } from "@/server/travel";

/** 관리자 화면의 내용. 관리자 표에 올라 있는 사람에게만 준다. */
export async function GET(request: Request) {
  if (!serverReady()) return fail("offline", 503);
  const user = await userOf(request);
  if (!user) return fail("auth", 401);
  if (!(await isAdmin(user))) return fail("forbidden", 403);
  try {
    return ok(await adminOverview());
  } catch (error) {
    return error instanceof TravelError ? fail(error.code, error.status) : fail("server", 500);
  }
}
