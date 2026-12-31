import { z } from "zod";
import { body, route } from "@/lib/http";
import { requireUser } from "@/lib/auth";
import { deleteLibraryItem, saveLibraryItem } from "@/lib/libraryRepo";
import { libraryFileId, librarySchema } from "@/lib/schemas";

type Ctx = { params: Promise<{ id: string }> };

export const PUT = route<Ctx>(async (req, { params }) => {
  const me = await requireUser();
  const { id } = await params;
  const b = await body(req, librarySchema.and(z.object({ file_id: libraryFileId.optional(), updated_at: z.string().max(40) })));
  const { warning } = await saveLibraryItem(id, { name: b.name, kind: b.kind, description: b.description, tags: b.tags }, b.file_id, b.updated_at, me);
  return { ok: true, warning };
});

export const DELETE = route<Ctx>(async (_req, { params }) => {
  const me = await requireUser();
  const { id } = await params;
  return { ok: true, ...(await deleteLibraryItem(id, me)) };
});
