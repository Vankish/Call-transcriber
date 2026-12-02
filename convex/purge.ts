import { v } from "convex/values";

import { internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";
import { retire } from "./media";

/**
 * Borrado definitivo, 7 días después de borrar en el PC. Se vacía la fila y se
 * borra todo lo que colgaba de ella; queda el hueco (ids y fechas) para que un
 * PC atrasado no la resucite. Para recuperar algo dentro del plazo, se quitan
 * `deletedAt` y `purgeAfter` desde el panel de Convex.
 */
export const PURGE_DELAY_MS = 7 * 24 * 60 * 60 * 1000;
const BATCH = 100;
const MAX_ROUNDS = 100;

/** Cada noche: reparte lo que ya ha cumplido el plazo, de una en una. */
export const run = internalMutation({
  args: { round: v.optional(v.number()) },
  returns: v.null(),
  handler: async (ctx, { round = 0 }) => {
    const now = Date.now();
    let more = false;
    for (const table of ["interview", "candidate", "project"] as const) {
      const due = await ctx.db
        .query(table as "interview")
        .withIndex("by_purge_after", (q) => q.gt("purgeAfter", 0).lte("purgeAfter", now))
        .take(BATCH);
      more ||= due.length === BATCH;
      for (const row of due) {
        // Recuperada a medias desde el panel: se le quita el plazo.
        if (row.deletedAt === undefined) {
          await ctx.db.patch(row._id, { purgeAfter: undefined });
          continue;
        }
        const id = row._id as string;
        if (table === "interview") {
          await ctx.scheduler.runAfter(0, internal.purge.interview, { id: row._id });
        } else {
          await ctx.scheduler.runAfter(0, internal.purge.parent, { table, id });
        }
      }
    }
    // Cuando hayan corrido los de este lote, el siguiente. Con margen y tope de
    // vueltas: si algo falla siempre, se reintenta mañana y no sin fin.
    if (more && round < MAX_ROUNDS) {
      await ctx.scheduler.runAfter(60_000, internal.purge.run, { round: round + 1 });
    }
    return null;
  },
});

export const interview = internalMutation({
  args: { id: v.id("interview") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const row = await ctx.db.get(id);
    // Lo recuperado mientras tanto no se toca.
    if (row === null || row.deletedAt === undefined || row.purgeAfter === undefined) return null;
    if (row.purgeAfter > Date.now()) return null;

    const children = [
      await ctx.db.query("comment").withIndex("by_interview_id_and_created_at", (q) => q.eq("interviewId", id)).take(BATCH),
      await ctx.db.query("shareLink").withIndex("by_interview_id", (q) => q.eq("interviewId", id)).take(BATCH),
      await ctx.db.query("accessLog").withIndex("by_interview_id_and_at", (q) => q.eq("interviewId", id)).take(BATCH),
      // Una por llamada, pero puede pesar 1 MB.
      await ctx.db.query("transcript").withIndex("by_interview_id", (q) => q.eq("interviewId", id)).take(2),
    ];
    for (const rows of children) for (const child of rows) await ctx.db.delete(child._id);
    if (children.some((rows) => rows.length === BATCH)) {
      await ctx.scheduler.runAfter(0, internal.purge.interview, { id });
      return null;
    }
    const files = await ctx.db.query("media").withIndex("by_interview_id", (q) => q.eq("interviewId", id)).collect();
    for (const file of files) {
      if (file.deletedAt === undefined) await retire(ctx, file, "llamada borrada");
      // La ruta lleva el nombre de la persona.
      await ctx.db.patch(file._id, { localRelPath: "", sha256: "" });
    }
    await ctx.db.patch(id, { sessionName: "", interviewerName: "", summaryText: "", durationSec: 0, purgeAfter: undefined });
    return null;
  },
});

/** Un perfil o una carpeta: primero lo que tienen dentro, luego ellos. */
export const parent = internalMutation({
  args: { table: v.union(v.literal("candidate"), v.literal("project")), id: v.string() },
  returns: v.null(),
  handler: async (ctx, { table, id: raw }) => {
    const now = Date.now();
    const id = ctx.db.normalizeId(table as "candidate", raw);
    const row = id === null ? null : await ctx.db.get(id);
    if (row === null || row.deletedAt === undefined || row.purgeAfter === undefined) return null;
    if (row.purgeAfter > now) return null;
    // Los hijos que aún se vean se ocultan con el plazo ya cumplido, por lotes, y
    // el padre solo se vacía cuando no queda ninguno por marcar.
    const mark = { deletedAt: row.deletedAt, purgeAfter: now, updatedAt: now };
    if (table === "candidate") {
      const calls = await ctx.db
        .query("interview")
        .withIndex("by_candidate_id", (q) => q.eq("candidateId", row._id))
        .filter((q) => q.eq(q.field("deletedAt"), undefined))
        .take(BATCH);
      for (const call of calls) {
        await ctx.db.patch(call._id, mark);
        await ctx.scheduler.runAfter(0, internal.purge.interview, { id: call._id });
      }
      if (calls.length === BATCH) {
        await ctx.scheduler.runAfter(0, internal.purge.parent, { table, id: raw });
        return null;
      }
      await ctx.db.patch(row._id, {
        name: "", email: "", phone: "", role: "", notes: "", crm: null,
        candidateStatus: "pendiente", consentGiven: false, consentAt: null, purgeAfter: undefined,
      });
      return null;
    }
    const projectId = ctx.db.normalizeId("project", raw)!;
    const people = await ctx.db
      .query("candidate")
      .withIndex("by_project_id", (q) => q.eq("projectId", projectId))
      .filter((q) => q.eq(q.field("deletedAt"), undefined))
      .take(BATCH);
    for (const person of people) {
      await ctx.db.patch(person._id, mark);
      await ctx.scheduler.runAfter(0, internal.purge.parent, { table: "candidate", id: person._id });
    }
    if (people.length === BATCH) {
      await ctx.scheduler.runAfter(0, internal.purge.parent, { table, id: raw });
      return null;
    }
    await ctx.db.patch(projectId, {
      name: "", company: "", evaluationCriteria: [], interviewers: [], purgeAfter: undefined,
    });
    return null;
  },
});
