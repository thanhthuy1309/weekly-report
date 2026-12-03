// Ký và đọc cookie phiên. Dùng được cả ở middleware (Edge) lẫn server.
import { jwtVerify, SignJWT } from "jose";
import type { Role } from "./types";

export const SESSION_COOKIE = "wr_session";
export const SESSION_DAYS = 7;

export interface SessionClaims {
  sub: string; // user_id
  sv: number; // session_version
  role: Role;
  name: string;
  mid: string; // member_id
}

function key() {
  const s = process.env.SESSION_SECRET ?? "";
  if (s.length < 32) throw new Error("SESSION_SECRET phải dài tối thiểu 32 ký tự");
  return new TextEncoder().encode(s);
}

export async function signSession(c: SessionClaims): Promise<string> {
  return new SignJWT({ sv: c.sv, role: c.role, name: c.name, mid: c.mid })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(c.sub)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(key());
}

export async function verifySession(token: string | undefined): Promise<SessionClaims | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    return {
      sub: String(payload.sub),
      sv: Number(payload.sv),
      role: payload.role as Role,
      name: String(payload.name ?? ""),
      mid: String(payload.mid ?? ""),
    };
  } catch {
    return null;
  }
}

export const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: SESSION_DAYS * 86400,
};
