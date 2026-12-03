import { NextResponse, type NextRequest } from "next/server";
import { readUsers, updateUser } from "@/lib/repo";
import { cookieOptions, SESSION_COOKIE, signSession } from "@/lib/session";
import { finishGoogleLogin, OAUTH_COOKIE, OAUTH_COOKIE_PATH, readState } from "@/lib/googleOAuth";

/** Google chuyển về đây: kiểm tra state, xác minh ID token, khớp email với sheet Users rồi tạo phiên. */
export async function GET(req: NextRequest) {
  const fail = (code: string) => {
    const res = NextResponse.redirect(new URL(`/login?error=${code}`, req.url));
    res.cookies.set(OAUTH_COOKIE, "", { path: OAUTH_COOKIE_PATH, maxAge: 0 });
    return res;
  };
  const q = req.nextUrl.searchParams;
  if (q.get("error")) return fail("google_cancel");
  const st = readState(req.cookies.get(OAUTH_COOKIE)?.value);
  const code = q.get("code");
  if (!st || !code || q.get("state") !== st.state) return fail("google_state");

  let email: string;
  try {
    ({ email } = await finishGoogleLogin(req.url, code, st));
  } catch (e) {
    console.error("google login finish:", e);
    return fail((e as Error).message === "unverified" ? "google_unverified" : "google_failed");
  }

  const { users } = await readUsers(true);
  const u = users.find((x) => x.email === email);
  if (!u || !u.active) return fail("google_unknown");

  await updateUser(u.user_id, { last_login_at: new Date().toISOString() });
  const token = await signSession({
    sub: u.user_id,
    sv: u.session_version,
    role: u.role,
    name: u.full_name,
    mid: u.member_id,
  });
  const res = NextResponse.redirect(new URL(st.next, req.url));
  res.cookies.set(SESSION_COOKIE, token, cookieOptions);
  res.cookies.set(OAUTH_COOKIE, "", { path: OAUTH_COOKIE_PATH, maxAge: 0 });
  return res;
}
