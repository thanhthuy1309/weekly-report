import { NextResponse, type NextRequest } from "next/server";
import { OAUTH_COOKIE, OAUTH_COOKIE_PATH, OAUTH_TTL_SEC, startGoogleLogin } from "@/lib/googleOAuth";

/** Bắt đầu đăng nhập Google: lưu state/PKCE/nonce vào cookie tạm rồi chuyển sang Google. */
export async function GET(req: NextRequest) {
  try {
    const { url, cookie } = startGoogleLogin(req.url, req.nextUrl.searchParams.get("next") ?? "/");
    const res = NextResponse.redirect(url);
    res.cookies.set(OAUTH_COOKIE, cookie, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: OAUTH_COOKIE_PATH,
      maxAge: OAUTH_TTL_SEC,
    });
    return res;
  } catch (e) {
    console.error("google login start:", e);
    return NextResponse.redirect(new URL("/login?error=google_config", req.url));
  }
}
