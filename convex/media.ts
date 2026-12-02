import { v } from "convex/values";

import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  internalMutation,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server";
import { fail, notFound } from "./errors";
import { mediaFor } from "./interviewBundle";
import { takeRateLimit } from "./rateLimit";
import { ownedWorkspace, permits, requireAccess } from "./requireAccess";
import { requireUser } from "./requireUser";
import { liveShareLink, newShareToken, sha256Hex } from "./shareToken";
import { mediaKind, mediaSummary } from "./validators";

/**
 * Audio y vídeo en el almacén de archivos de Convex, por trozos de 8 MB.
 *
 * Lo que dice `mediaPart` es la verdad para reanudar, aunque la app se haya
 * cerrado a mitad o se siga desde otro PC. Los trozos nunca se juntan: al
 * reproducir, `mediaHttp.ts` sirve el que toca, comprobando antes el permiso.
 */

export const PART_SIZE = 8 * 1024 * 1024;
const TICKET_TTL_MS = 60 * 60 * 1000;
// 1.000 partes son 8 GB. Todas se leen en una transacción al cerrar, así que el
// tope va muy por debajo de los límites de lectura de Convex.
const MAX_PARTS = 1000;
const MAX_SIGN_PER_CALL = 100;
const PLAYS_PER_MINUTE = 60;
// Cada petición lee un trozo entero (8 MB) aunque pida un byte, y eso se paga.
const PARTS_PER_MINUTE = 120;
const PURGE_BATCH = 100;

const partCount = (bytes: number) => Math.max(1, Math.ceil(bytes / PART_SIZE));
const partLength = (media: Doc<"media">, n: number) =>
  Math.min(media.partSize, media.bytes - (n - 1) * media.partSize);

// La ruta relativa se usa en el otro PC para dejar el archivo en su carpeta:
// una ruta absoluta o con ".." podría escribir fuera de Documentos\CallTranscriber.
const checkRelPath = (localRelPath: string) => {
  const parts = localRelPath.split(/[\\/]/);
  if (
    localRelPath.trim() === "" ||
    localRelPath.length > 500 ||
    /^[a-zA-Z]:/.test(localRelPath) ||
    localRelPath.startsWith("/") ||
    localRelPath.startsWith("\\") ||
    parts.some((p) => p === "..")
  ) {
    throw fail("invalid_argument", "La ruta del archivo no es válida.");
  }
};

/** El archivo y el permiso de quien llama sobre su llamada. */
const loadMedia = async (
  ctx: Pick<QueryCtx, "auth" | "db">,
  mediaId: Id<"media">,
  need: "read" | "write",
): Promise<Doc<"media">> => {
  const media = await ctx.db.get(mediaId);
  if (media === null || media.deletedAt !== undefined) throw notFound();
  await requireAccess(ctx, { interviewId: media.interviewId }, need);
  return media;
};

// ── Empezar ───────────────────────────────────────────────────────────────────

const startResult = v.object({
  mediaId: v.id("media"),
  alreadyUploaded: v.boolean(),
  partSize: v.number(),
  partsDone: v.array(v.object({ partNumber: v.number() })),
});

const startArgs = {
  interviewLocalId: v.string(),
  kind: mediaKind,
  mimeType: v.string(),
  bytes: v.number(),
  sha256: v.string(),
  localRelPath: v.string(),
  durationSec: v.optional(v.number()),
};

/** Borrar un archivo que ya no está lanza: no debe tumbar el resto del lote. */
export const deleteFile = async (ctx: Pick<MutationCtx, "db" | "storage">, id: Id<"_storage">) => {
  if ((await ctx.db.system.get(id)) !== null) await ctx.storage.delete(id);
};

const partsOf = (db: QueryCtx["db"], mediaId: Id<"media">) =>
  db
    .query("mediaPart")
    .withIndex("by_media_id_and_part_number", (q) => q.eq("mediaId", mediaId))
    .collect();

export const startUpload = mutation({
  args: startArgs,
  returns: startResult,
  handler: async (ctx, args) => {
    const userId = await requireUser(ctx);
    const workspace = await ownedWorkspace(ctx.db, userId);
    if (workspace === null) {
      throw fail("no_workspace", "Todavía no tienes un espacio en la nube.");
    }
    const interview = await ctx.db
      .query("interview")
      .withIndex("by_workspace_id_and_local_id", (q) =>
        q.eq("workspaceId", workspace._id).eq("localId", args.interviewLocalId),
      )
      .unique();
    if (interview === null) {
      throw fail("not_found", "Esa llamada todavía no está en la nube: sincronízala primero.");
    }
    await requireAccess(ctx, { interviewId: interview._id }, "write");

    const sha256 = args.sha256.trim().toLowerCase();
    if (!/^[0-9a-f]{64}$/.test(sha256)) {
      throw fail("invalid_argument", "El sha256 del archivo no es válido.");
    }
    if (!Number.isInteger(args.bytes) || args.bytes <= 0 || partCount(args.bytes) > MAX_PARTS) {
      throw fail("invalid_argument", "El tamaño del archivo no es válido.");
    }
    checkRelPath(args.localRelPath);
    const mimeType = args.mimeType.trim().slice(0, 200) || "application/octet-stream";
    const now = Date.now();

    // 1. Lo que ya está arriba no se vuelve a subir.
    const sameHash = await ctx.db
      .query("media")
      .withIndex("by_workspace_id_and_sha256", (q) =>
        q.eq("workspaceId", workspace._id).eq("sha256", sha256),
      )
      .collect();
    const uploaded = sameHash.filter((m) => m.uploadStatus === "done" && m.deletedAt === undefined);
    const here = uploaded.find((m) => m.interviewId === interview._id && m.kind === args.kind);
    const siblings = await ctx.db
      .query("media")
      .withIndex("by_interview_id_and_kind", (q) =>
        q.eq("interviewId", interview._id).eq("kind", args.kind),
      )
      .collect();

    if (here !== undefined) {
      // El archivo volvió a una versión ya subida: la otra, a medias, sobra.
      for (const old of siblings) {
        if (old.deletedAt === undefined && old.uploadStatus !== "done") {
          await retire(ctx, old, "sustituida por otra subida");
        }
      }
      return { mediaId: here._id, alreadyUploaded: true, partSize: here.partSize, partsDone: [] };
    }

    if (uploaded.length > 0) {
      // El mismo archivo ya subido para otra llamada: se apunta aquí también,
      // reutilizando sus trozos.
      const source = uploaded[0];
      const mediaId = await ctx.db.insert("media", {
        workspaceId: workspace._id,
        interviewId: interview._id,
        kind: args.kind,
        partsOwnerId: source.partsOwnerId ?? source._id,
        mimeType,
        bytes: args.bytes,
        durationSec: args.durationSec,
        sha256,
        localRelPath: args.localRelPath,
        uploadStatus: "done",
        partSize: source.partSize,
        createdAt: now,
        lastActivityAt: now,
        completedAt: now,
      });
      await retireOthers(ctx, siblings, mediaId);
      return { mediaId, alreadyUploaded: true, partSize: source.partSize, partsDone: [] };
    }

    // 2. Una subida a medias del mismo archivo: se sigue desde donde iba.
    const resumable = siblings.find(
      (m) =>
        m.deletedAt === undefined &&
        m.sha256 === sha256 &&
        (m.uploadStatus === "pending" || m.uploadStatus === "uploading"),
    );
    if (resumable !== undefined) {
      const parts = await partsOf(ctx.db, resumable._id);
      return {
        mediaId: resumable._id,
        alreadyUploaded: false,
        partSize: resumable.partSize,
        partsDone: parts.map(({ partNumber }) => ({ partNumber })),
      };
    }

    // 3. Subida nueva. Las que hubiera a medias de otra versión del archivo se
    // cancelan; la versión terminada anterior sigue visible hasta que esta acabe.
    for (const old of siblings) {
      if (old.deletedAt === undefined && old.uploadStatus !== "done") {
        await retire(ctx, old, "sustituida por otra subida");
      }
    }
    const mediaId = await ctx.db.insert("media", {
      workspaceId: workspace._id,
      interviewId: interview._id,
      kind: args.kind,
      mimeType,
      bytes: args.bytes,
      durationSec: args.durationSec,
      sha256,
      localRelPath: args.localRelPath,
      uploadStatus: "uploading",
      partSize: PART_SIZE,
      createdAt: now,
      lastActivityAt: now,
    });
    return { mediaId, alreadyUploaded: false, partSize: PART_SIZE, partsDone: [] };
  },
});

/** Las demás versiones de ese archivo dejan de verse. */
const retireOthers = async (
  ctx: Pick<MutationCtx, "db" | "scheduler">,
  siblings: Doc<"media">[],
  keepId: Id<"media">,
) => {
  for (const old of siblings) {
    if (old._id === keepId || old.deletedAt !== undefined) continue;
    await retire(ctx, old, "sustituida por otra subida");
  }
};

/** Oculta un archivo y, si nadie más usa sus trozos, los borra: ocupan y se pagan. */
export const retire = async (
  ctx: Pick<MutationCtx, "db" | "scheduler">,
  media: Doc<"media">,
  reason: string,
) => {
  await ctx.db.patch(
    media._id,
    media.uploadStatus === "done"
      ? { deletedAt: Date.now() }
      : { uploadStatus: "error", error: reason, deletedAt: Date.now() },
  );
  await ctx.scheduler.runAfter(0, internal.media.purgeParts, {
    ownerId: media.partsOwnerId ?? media._id,
  });
};

export const purgeParts = internalMutation({
  args: { ownerId: v.id("media") },
  returns: v.null(),
  handler: async (ctx, { ownerId }) => {
    const owner = await ctx.db.get(ownerId);
    if (owner !== null && owner.deletedAt === undefined) return null;
    const sharers = await ctx.db
      .query("media")
      .withIndex("by_parts_owner_id", (q) => q.eq("partsOwnerId", ownerId))
      .collect();
    if (sharers.some((m) => m.deletedAt === undefined)) return null;
    const parts = await ctx.db
      .query("mediaPart")
      .withIndex("by_media_id_and_part_number", (q) => q.eq("mediaId", ownerId))
      .take(PURGE_BATCH);
    for (const part of parts) {
      await deleteFile(ctx, part.storageId);
      await ctx.db.delete(part._id);
    }
    if (parts.length === PURGE_BATCH) {
      await ctx.scheduler.runAfter(0, internal.media.purgeParts, { ownerId });
    }
    return null;
  },
});

// ── Partes ────────────────────────────────────────────────────────────────────

const requireUploading = (media: Doc<"media">) => {
  if (media.uploadStatus !== "uploading") {
    throw fail("upload_state", "Esa subida no está en marcha.");
  }
};
const requirePart = (media: Doc<"media">, n: number) => {
  if (!Number.isInteger(n) || n < 1 || n > partCount(media.bytes)) {
    throw fail("invalid_argument", `La parte ${n} no existe en este archivo.`);
  }
};

export const signParts = mutation({
  args: { mediaId: v.id("media"), partNumbers: v.array(v.number()) },
  returns: v.array(v.object({ partNumber: v.number(), url: v.string() })),
  handler: async (ctx, { mediaId, partNumbers }) => {
    if (partNumbers.length > MAX_SIGN_PER_CALL) {
      throw fail("batch_too_large", `Se firman como mucho ${MAX_SIGN_PER_CALL} partes por llamada.`);
    }
    const media = await loadMedia(ctx, mediaId, "write");
    requireUploading(media);
    for (const n of partNumbers) requirePart(media, n);
    return await Promise.all(
      partNumbers.map(async (partNumber) => ({
        partNumber,
        url: await ctx.storage.generateUploadUrl(),
      })),
    );
  },
});

export const completePart = mutation({
  args: { mediaId: v.id("media"), partNumber: v.number(), storageId: v.id("_storage") },
  returns: v.null(),
  handler: async (ctx, { mediaId, partNumber, storageId }) => {
    const media = await loadMedia(ctx, mediaId, "write");
    requireUploading(media);
    requirePart(media, partNumber);
    const claimed = await ctx.db
      .query("mediaPart")
      .withIndex("by_storage_id", (q) => q.eq("storageId", storageId))
      .unique();
    if (claimed !== null) {
      // La misma petición repetida (la respuesta se perdió por el camino).
      if (claimed.mediaId === mediaId && claimed.partNumber === partNumber) return null;
      throw fail("invalid_argument", "Ese trozo ya es de otro archivo.");
    }
    const file = await ctx.db.system.get(storageId);
    if (file === null || file.size !== partLength(media, partNumber)) {
      // No es fatal: la cola lo reintenta.
      throw fail("upload_state", `La parte ${partNumber} no ha llegado entera.`);
    }
    // Una parte subida dos veces (reintento) se queda con la última.
    const previous = await ctx.db
      .query("mediaPart")
      .withIndex("by_media_id_and_part_number", (q) =>
        q.eq("mediaId", mediaId).eq("partNumber", partNumber),
      )
      .unique();
    if (previous !== null) {
      await deleteFile(ctx, previous.storageId);
      await ctx.db.patch(previous._id, { storageId });
    } else {
      await ctx.db.insert("mediaPart", { mediaId, partNumber, storageId });
    }
    await ctx.db.patch(mediaId, { lastActivityAt: Date.now() });
    return null;
  },
});

// ── Cerrar o cancelar ─────────────────────────────────────────────────────────

export const complete = mutation({
  args: { mediaId: v.id("media") },
  returns: v.null(),
  handler: async (ctx, { mediaId }) => {
    const media = await loadMedia(ctx, mediaId, "write");
    if (media.uploadStatus === "done") return null;
    requireUploading(media);
    const missing = partCount(media.bytes) - (await partsOf(ctx.db, mediaId)).length;
    if (missing > 0) {
      throw fail("upload_state", `Faltan partes por subir (${missing}). Sigue la subida antes de cerrarla.`);
    }
    await ctx.db.patch(mediaId, { uploadStatus: "done", completedAt: Date.now(), error: undefined });
    // Ahora sí: la versión anterior de este archivo deja de verse.
    const siblings = await ctx.db
      .query("media")
      .withIndex("by_interview_id_and_kind", (q) =>
        q.eq("interviewId", media.interviewId).eq("kind", media.kind),
      )
      .collect();
    await retireOthers(ctx, siblings, mediaId);
    return null;
  },
});

export const abort = mutation({
  args: { mediaId: v.id("media") },
  returns: v.null(),
  handler: async (ctx, { mediaId }) => {
    const media = await loadMedia(ctx, mediaId, "write");
    if (media.uploadStatus === "done") {
      throw fail("upload_state", "Esa subida ya terminó: no se puede cancelar.");
    }
    await retire(ctx, media, "cancelada");
    return null;
  },
});

/**
 * Limpieza diaria: permisos de reproducción caducados y trozos que llegaron a
 * Convex pero nadie apuntó (la app se cerró justo entonces). A los de
 * menos de un día aún pueden apuntarlos. También retira las subidas abandonadas.
 */
const DAY_MS = 24 * 60 * 60 * 1000;
const ABANDONED_MS = 14 * DAY_MS;
export const cleanup = internalMutation({
  args: { cursor: v.optional(v.string()), now: v.optional(v.number()) },
  returns: v.null(),
  handler: async (ctx, { cursor, now: startedAt }) => {
    // La misma hora en todas las páginas: un cursor solo vale para su consulta.
    const now = startedAt ?? Date.now();
    const expired = await ctx.db
      .query("playTicket")
      .withIndex("by_expires_at", (q) => q.lt("expiresAt", now))
      .take(500);
    for (const ticket of expired) await ctx.db.delete(ticket._id);
    const abandoned = await ctx.db
      .query("media")
      .withIndex("by_upload_status_and_last_activity_at", (q) =>
        q.eq("uploadStatus", "uploading").lt("lastActivityAt", now - ABANDONED_MS),
      )
      .take(50);
    for (const media of abandoned) await retire(ctx, media, "abandonada");
    const page = await ctx.db.system
      .query("_storage")
      .withIndex("by_creation_time", (q) =>
        q.lt("_creationTime", now - DAY_MS),
      )
      .paginate({ cursor: cursor ?? null, numItems: 200 });
    for (const file of page.page) {
      const used = await ctx.db
        .query("mediaPart")
        .withIndex("by_storage_id", (q) => q.eq("storageId", file._id))
        .first();
      const site = await ctx.db
        .query("siteFile")
        .withIndex("by_storage_id", (q) => q.eq("storageId", file._id))
        .first();
      if (used === null && site === null) await ctx.storage.delete(file._id);
    }
    if (!page.isDone) {
      await ctx.scheduler.runAfter(0, internal.media.cleanup, { cursor: page.continueCursor, now });
    }
    return null;
  },
});

// ── Ver ───────────────────────────────────────────────────────────────────────

export const listForInterview = query({
  args: { interviewId: v.id("interview") },
  returns: v.array(mediaSummary),
  handler: async (ctx, { interviewId }) => {
    await requireAccess(ctx, { interviewId }, "read");
    return await mediaFor(ctx.db, interviewId);
  },
});

/**
 * Comprueba quién pide reproducir, lo apunta y da un permiso de una hora. Con `shareToken`, vale un enlace
 * de cliente vivo de esa misma llamada; sin él, un member con lectura.
 */
export const playbackUrl = mutation({
  args: { mediaId: v.id("media"), shareToken: v.optional(v.string()) },
  returns: v.object({ url: v.string(), expiresAt: v.number() }),
  handler: async (ctx, { mediaId, shareToken }) => {
    const now = Date.now();
    const media = await ctx.db.get(mediaId);
    if (shareToken !== undefined) {
      const live = await liveShareLink(ctx.db, shareToken, now);
      // Caducado, revocado o de otra llamada: lo mismo que si no existiera.
      if (
        live === null ||
        media === null ||
        media.deletedAt !== undefined ||
        media.interviewId !== live.link.interviewId
      ) {
        throw notFound();
      }
      if (!(await takeRateLimit(ctx, `media.play:${live.link._id}`, PLAYS_PER_MINUTE, now))) {
        throw fail("rate_limited", "Demasiadas peticiones. Espera un minuto.");
      }
      if (media.uploadStatus !== "done") throw fail("upload_state", "El archivo aún se está subiendo.");
      await ctx.db.insert("accessLog", {
        workspaceId: media.workspaceId,
        interviewId: media.interviewId,
        shareLinkId: live.link._id,
        action: "play_media",
        at: now,
      });
      return await newTicket(ctx, { mediaId, shareLinkId: live.link._id }, now);
    }
    if (media === null || media.deletedAt !== undefined) throw notFound();
    const { member } = await requireAccess(ctx, { interviewId: media.interviewId }, "read");
    if (media.uploadStatus !== "done") throw fail("upload_state", "El archivo aún se está subiendo.");
    await ctx.db.insert("accessLog", {
      workspaceId: media.workspaceId,
      interviewId: media.interviewId,
      memberId: member._id,
      action: "play_media",
      at: now,
    });
    return await newTicket(ctx, { mediaId, memberId: member._id }, now);
  },
});

const newTicket = async (
  ctx: Pick<MutationCtx, "db">,
  who: { mediaId: Id<"media">; memberId?: Id<"member">; shareLinkId?: Id<"shareLink"> },
  now: number,
) => {
  const token = newShareToken();
  const expiresAt = now + TICKET_TTL_MS;
  await ctx.db.insert("playTicket", { ...who, tokenHash: await sha256Hex(token), expiresAt });
  return { url: `${process.env.CONVEX_SITE_URL}/media/${token}`, expiresAt };
};

/** Con un permiso vivo, el trozo donde cae el byte `start` (negativo: desde el final). */
export const partForTicket = internalMutation({
  args: { tokenHash: v.string(), start: v.number() },
  returns: v.union(
    v.null(),
    v.literal("rate_limited"),
    v.object({
      storageId: v.union(v.id("_storage"), v.null()), // null: fuera del archivo
      partStart: v.number(),
      start: v.number(),
      bytes: v.number(),
      mimeType: v.string(),
    }),
  ),
  handler: async (ctx, { tokenHash, start: asked }) => {
    const ticket = await ctx.db
      .query("playTicket")
      .withIndex("by_token_hash", (q) => q.eq("tokenHash", tokenHash))
      .unique();
    const now = Date.now();
    if (ticket === null || ticket.expiresAt <= now) return null;
    const media = await ctx.db.get(ticket.mediaId);
    if (media === null || media.deletedAt !== undefined || media.uploadStatus !== "done") return null;
    const interview = await ctx.db.get(media.interviewId);
    if (interview === null || interview.deletedAt !== undefined) return null;
    const candidate = await ctx.db.get(interview.candidateId);
    const project = await ctx.db.get(interview.projectId);
    if (!candidate || candidate.deletedAt !== undefined) return null;
    if (!project || project.deletedAt !== undefined) return null;
    // Se vuelve a mirar en cada trozo: quitar el acceso corta lo que se esté viendo.
    if (ticket.shareLinkId !== undefined) {
      const link = await ctx.db.get(ticket.shareLinkId);
      if (link === null || link.revokedAt !== undefined || link.expiresAt <= now) return null;
    } else {
      const member = ticket.memberId ? await ctx.db.get(ticket.memberId) : null;
      if (member === null || !permits(member, project._id, "read")) return null;
    }
    const who = ticket.shareLinkId ?? ticket.memberId;
    if (!(await takeRateLimit(ctx, `media.part:${who}`, PARTS_PER_MINUTE, now))) return "rate_limited";
    const start = asked < 0 ? Math.max(0, media.bytes + asked) : asked;
    const n = Math.floor(start / media.partSize) + 1;
    const part =
      start >= media.bytes
        ? null
        : await ctx.db
            .query("mediaPart")
            .withIndex("by_media_id_and_part_number", (q) =>
              q.eq("mediaId", media.partsOwnerId ?? media._id).eq("partNumber", n),
            )
            .unique();
    return {
      storageId: part?.storageId ?? null,
      partStart: (n - 1) * media.partSize,
      start,
      bytes: media.bytes,
      mimeType: media.mimeType,
    };
  },
});
