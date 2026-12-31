import { z } from "zod";
import { body, route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { env } from "@/lib/env";
import { addLibraryItem, readLibrary } from "@/lib/libraryRepo";
import { readUsers } from "@/lib/repo";
import { libraryFileId, librarySchema } from "@/lib/schemas";
import type { LibraryData } from "@/lib/library";

export const GET = route(async () => {
  await requireUser();
  const [rows, { users }] = await Promise.all([readLibrary(), readUsers()]);
  const names = new Map(users.map((u) => [u.user_id, u.full_name]));
  const data: LibraryData = {
    configured: !!env.libraryFolderId,
    items: rows.map(({ file_id: _, updated_by, ...r }) => ({ ...r, owner_name: names.get(r.owner_id) ?? "", updated_by_name: names.get(updated_by) ?? "" })),
  };
  return data;
});

/** Ghi mục mới sau khi trình duyệt đã upload file xong. */
export const POST = route(async (req) => {
  const me = await requireUser();
  const { file_id, ...input } = await body(req, librarySchema.and(z.object({ file_id: libraryFileId })));
  const { id } = await addLibraryItem({ name: input.name, kind: input.kind, description: input.description, tags: input.tags }, file_id, me);
  return { ok: true, id };
});
