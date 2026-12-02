import { v } from "convex/values";

import { deleteFile } from "./media";
import { internalMutation, internalQuery } from "./_generated/server";

/** La web publicada. Todo interno: solo lo llama quien tiene acceso al despliegue. */

export const uploadUrl = internalMutation({
  args: {},
  returns: v.string(),
  handler: (ctx) => ctx.storage.generateUploadUrl(),
});

/** Cambia la web entera de golpe: nadie ve media versión vieja y media nueva. */
export const publish = internalMutation({
  args: {
    files: v.array(v.object({ path: v.string(), storageId: v.id("_storage"), contentType: v.string() })),
  },
  returns: v.null(),
  handler: async (ctx, { files }) => {
    if (!files.some((f) => f.path === "/index.html")) throw new Error("Falta /index.html");
    const paths = new Set(files.map((f) => f.path));
    for (const old of await ctx.db.query("siteFile").collect()) {
      // Los assets de la versión anterior aguantan una publicación más: quien
      // acaba de recibir el index.html viejo todavía los va a pedir.
      if (old.path.startsWith("/assets/") && !old.previous && !paths.has(old.path)) {
        await ctx.db.patch(old._id, { previous: true });
        continue;
      }
      await deleteFile(ctx, old.storageId);
      await ctx.db.delete(old._id);
    }
    for (const file of files) await ctx.db.insert("siteFile", file);
    return null;
  },
});

/** El archivo de esa ruta o, si es una pantalla de la web (/i/…, /l/…), index.html. */
export const fileFor = internalQuery({
  args: { path: v.string() },
  returns: v.union(v.null(), v.object({ path: v.string(), storageId: v.id("_storage"), contentType: v.string() })),
  handler: async (ctx, { path }) => {
    const find = (p: string) =>
      ctx.db.query("siteFile").withIndex("by_path", (q) => q.eq("path", p)).unique();
    const isFile = /\.[a-z0-9]+$/i.test(path);
    const file = isFile ? await find(path) : await find("/index.html");
    return file && { path: file.path, storageId: file.storageId, contentType: file.contentType };
  },
});
