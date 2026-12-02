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

/** Cada noche: reparte lo que ya ha cumplido el plazo, de una en una. */
export const run = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const now = Date.now();
    for (const table of ["interview", "candidate", "project"] as const) {
      const due = await ctx.db
        .query(table as "interview")
        .withIndex("by_purge_after", (q) => q.gt("purgeAfter", 0).lte("purgeAfter", now))
        .take(BATCH);
      for (const row of due) {
        const id = row._id as string;
        if (table === "interview") {
          await ctx.scheduler.runAfter(0, internal.purge.interview, { id: row._id });
        } else {
          await ctx.scheduler.runAfter(0, internal.purge.parent, { table, id });
        }
      }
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
      await ctx.db.patch(file._id, { localRelPath: "" });
    }
    await ctx.db.patch(id, { sessionName: "", interviewerName: "", summaryText: "", purgeAfter: undefined });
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
    const hidden = { deletedAt: row.deletedAt, purgeAfter: now, updatedAt: now };

    if (table === "candidate") {
      const calls = await ctx.db.query("interview").withIndex("by_candidate_id", (q) => q.eq("candidateId", row._id)).collect();
      for (const call of calls) {
        if (call.deletedAt === undefined) await ctx.db.patch(call._id, hidden);
        if (call.deletedAt === undefined || call.purgeAfter !== undefined) {
          await ctx.scheduler.runAfter(0, internal.purge.interview, { id: call._id });
        }
      }
      await ctx.db.patch(row._id, {
        name: "", email: "", phone: "", role: "", notes: "", crm: null, purgeAfter: undefined,
      });
      return null;
    }
    const projectId = ctx.db.normalizeId("project", raw)!;
    const people = await ctx.db.query("candidate").withIndex("by_project_id", (q) => q.eq("projectId", projectId)).collect();
    for (const person of people) {
      if (person.deletedAt === undefined) await ctx.db.patch(person._id, hidden);
      if (person.deletedAt === undefined || person.purgeAfter !== undefined) {
        await ctx.scheduler.runAfter(0, internal.purge.parent, { table: "candidate", id: person._id });
      }
    }
    await ctx.db.patch(projectId, {
      name: "", company: "", evaluationCriteria: [], interviewers: [], purgeAfter: undefined,
    });
    return null;
  },
});
