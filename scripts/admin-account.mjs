// 관리자 계정을 만들거나 비밀번호를 새로 정한다. 서버 비밀 키가 필요하므로 이 PC에서만 돌린다.
//
//   node scripts/admin-account.mjs                 관리자 계정을 만들고(이미 있으면 비밀번호만 새로) 표에 올린다
//   node scripts/admin-account.mjs 아이디@도메인   아이디를 직접 정할 때
//
// 아이디와 비밀번호는 화면에 찍지 않고 프로젝트 폴더의 .admin-login.txt 에만 적는다(깃에서 제외됨).
// 기본 아이디는 실제 메일함이 없는 주소(.invalid)다. 누구의 개인정보도 쓰지 않고, 메일로 비밀번호를 가로챌 수도 없다.
import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

function env(name) {
  const line = readFileSync(".env.local", "utf8")
    .split(/\r?\n/)
    .find((l) => l.startsWith(`${name}=`));
  return line ? line.slice(name.length + 1).trim() : "";
}

const url = env("NEXT_PUBLIC_SUPABASE_URL");
const secret = env("SUPABASE_SECRET_KEY");
if (!url || !secret) {
  console.error(".env.local 에 NEXT_PUBLIC_SUPABASE_URL 과 SUPABASE_SECRET_KEY 가 있어야 합니다.");
  process.exit(1);
}

const email = (process.argv[2] ?? "admin@sanneomeosan.invalid").trim().toLowerCase();
const password = randomBytes(18).toString("base64url");
const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

let userId = null;
for (let page = 1; page <= 20 && !userId; page++) {
  const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
  if (error) throw error;
  userId = data.users.find((u) => u.email === email)?.id ?? null;
  if (data.users.length < 200) break;
}

if (userId) {
  const { error } = await admin.auth.admin.updateUserById(userId, { password });
  if (error) throw error;
} else {
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  userId = data.user.id;
}

const { error } = await admin.from("travel_admins").upsert({ user_id: userId }, { onConflict: "user_id" });
if (error) throw error;

writeFileSync(".admin-login.txt", `산넘어산 관리자 화면: /admin\n아이디: ${email}\n비밀번호: ${password}\n\n이 파일은 깃에 올라가지 않습니다. 비밀번호 관리 앱에 옮겨 적은 뒤 지워도 됩니다.\n다시 만들려면: node scripts/admin-account.mjs\n`);
console.log("관리자 계정을 준비했습니다. 아이디와 비밀번호는 .admin-login.txt 에 있습니다.");
