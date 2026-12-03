import "server-only";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { HttpError } from "./errors";

type Handler<C> = (req: Request, ctx: C) => Promise<Response | unknown>;

/** Bọc route handler: trả JSON, đổi lỗi thành mã HTTP và thông báo tiếng Việt. */
export function route<C = unknown>(fn: Handler<C>) {
  return async (req: Request, ctx: C) => {
    try {
      const out = await fn(req, ctx);
      if (out instanceof Response) return out;
      return NextResponse.json(out ?? { ok: true });
    } catch (e) {
      if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status });
      if (e instanceof ZodError)
        return NextResponse.json({ error: "Dữ liệu không hợp lệ: " + e.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ") }, { status: 400 });
      console.error(e);
      const msg = e instanceof Error ? e.message : String(e);
      return NextResponse.json({ error: `Lỗi máy chủ: ${msg}` }, { status: 500 });
    }
  };
}

export async function body<T>(req: Request, schema: { parse: (v: unknown) => T }): Promise<T> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    throw new HttpError(400, "Body không phải JSON");
  }
  return schema.parse(json);
}
