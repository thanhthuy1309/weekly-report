import "server-only";
import { createHash, randomBytes } from "crypto";
import { OAuth2Client } from "google-auth-library";
import { env } from "./env";

export const OAUTH_COOKIE = "wr_oauth";
export const OAUTH_COOKIE_PATH = "/api/auth/google";
export const OAUTH_TTL_SEC = 600;

/** Địa chỉ gốc của web: APP_URL nếu có, không thì lấy từ request (localhost / *.vercel.app). */
export function appOrigin(reqUrl: string) {
  return env.appUrl || new URL(reqUrl).origin;
}
export const redirectUri = (reqUrl: string) => `${appOrigin(reqUrl)}/api/auth/google/callback`;

/** Chỉ cho phép quay về đường dẫn nội bộ. */
export function safeNext(v: string | null | undefined) {
  return v && v.startsWith("/") && !v.startsWith("//") && !v.startsWith("/\\") ? v : "/";
}

export interface OAuthState {
  state: string;
  verifier: string;
  nonce: string;
  next: string;
}

const b64url = (b: Buffer) => b.toString("base64url");

/** Tạo state + PKCE + nonce, trả URL chuyển sang Google và giá trị lưu vào cookie tạm. */
export function startGoogleLogin(reqUrl: string, next: string) {
  const st: OAuthState = { state: b64url(randomBytes(24)), verifier: b64url(randomBytes(48)), nonce: b64url(randomBytes(24)), next: safeNext(next) };
  const challenge = b64url(createHash("sha256").update(st.verifier).digest());
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: env.googleClientId,
    redirect_uri: redirectUri(reqUrl),
    response_type: "code",
    scope: "openid email profile",
    state: st.state,
    nonce: st.nonce,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return { url: url.toString(), cookie: Buffer.from(JSON.stringify(st)).toString("base64url") };
}

export function readState(cookie: string | undefined): OAuthState | null {
  if (!cookie) return null;
  try {
    const s = JSON.parse(Buffer.from(cookie, "base64url").toString("utf8")) as OAuthState;
    return s.state && s.verifier && s.nonce ? s : null;
  } catch {
    return null;
  }
}

/** Đổi code lấy ID token, xác minh chữ ký/aud/nonce, trả email đã xác minh. */
export async function finishGoogleLogin(reqUrl: string, code: string, st: OAuthState): Promise<{ email: string; name: string }> {
  const client = new OAuth2Client({ clientId: env.googleClientId, clientSecret: env.googleClientSecret, redirectUri: redirectUri(reqUrl) });
  const { tokens } = await client.getToken({ code, codeVerifier: st.verifier, redirect_uri: redirectUri(reqUrl) });
  if (!tokens.id_token) throw new Error("no_id_token");
  const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: env.googleClientId });
  const p = ticket.getPayload();
  if (!p || p.nonce !== st.nonce) throw new Error("bad_nonce");
  if (!p.email || !p.email_verified) throw new Error("unverified");
  return { email: p.email.toLowerCase(), name: p.name ?? "" };
}
