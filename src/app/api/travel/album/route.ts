import { fail, ok, serverReady, userOf } from "@/server/supabase";
import { listAlbum, saveToAlbum } from "@/server/album";
import { TravelError } from "@/server/travel";

/**
 * 18차 후속: 나의 여행 사진첩. 익명 번호가 확인된 본인의 사진만 읽고 넣는다(다른 여행자에게는 보이지 않는다).
 * 한 사람에 10장(데이터베이스가 센다). 산넘어산 안에서 찍은 사진만 받는다(순간 담기가 만든 JPEG).
 */
export async function GET(request: Request) {
  if (!serverReady()) return fail("offline", 503);
  const user = await userOf(request);
  if (!user) return fail("auth", 401);
  try {
    return ok(await listAlbum(user));
  } catch (error) {
    return error instanceof TravelError ? fail(error.code, error.status) : fail("server", 500);
  }
}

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
    return ok({ photo: await saveToAlbum(user, form) });
  } catch (error) {
    return error instanceof TravelError ? fail(error.code, error.status) : fail("server", 500);
  }
}
