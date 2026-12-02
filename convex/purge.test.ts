import { afterEach, expect, test, vi } from "vitest";

import { api, internal } from "./_generated/api";
import { PURGE_DELAY_MS } from "./purge";
import { setup } from "./test.helpers";

afterEach(() => {
  vi.useRealTimers();
});

const prepare = async () => {
  vi.useFakeTimers();
  const h = await setup();
  const o = await h.owner();
  const storageId = await h.t.run((ctx) => ctx.storage.store(new Blob(["0123456789"])));
  const { mediaId } = await o.as.mutation(api.media.startUpload, {
    interviewLocalId: "i1", kind: "video", mimeType: "video/webm", bytes: 10,
    sha256: "a".repeat(64), localRelPath: "Acme/Perfil.webm",
  });
  await o.as.mutation(api.media.completePart, { mediaId, partNumber: 1, storageId });
  await o.as.mutation(api.media.complete, { mediaId });
  await o.as.mutation(api.comment.add, { interviewId: o.i1, body: "hola" });
  await o.as.mutation(api.share.create, { interviewId: o.i1, label: "C" });
  const purge = async () => {
    await h.t.mutation(internal.purge.run, {});
    await h.t.finishAllScheduledFunctions(vi.runAllTimers);
  };
  return { h, o, storageId, purge };
};

test.each(["interview", "candidate", "project"] as const)("borrar %s: se oculta ya y se vacía a los 7 días", async (kind) => {
  const { h, o, storageId, purge } = await prepare();
  const localIds = [{ interview: "i1", candidate: "c1", project: "p1" }[kind]];
  await o.as.mutation(api.sync.markDeleted, { kind, localIds, deletedAt: 1 });
  await expect(o.as.query(api.media.listForInterview, { interviewId: o.i1 })).rejects.toThrow(/No existe/);
  await purge();
  expect(await h.t.run(async (ctx) => (await ctx.db.system.get(storageId)) !== null)).toBe(true);

  vi.setSystemTime(Date.now() + PURGE_DELAY_MS + 1);
  await purge();
  const left = await h.t.run(async (ctx) => ({
    file: await ctx.db.system.get(storageId),
    transcript: await ctx.db.query("transcript").collect(),
    comment: await ctx.db.query("comment").collect(),
    link: await ctx.db.query("shareLink").collect(),
    call: await ctx.db.get(o.i1),
    other: await ctx.db.get(o.i2),
    media: await ctx.db.query("media").collect(),
    people: await ctx.db.query("candidate").collect(),
    projects: await ctx.db.query("project").collect(),
  }));
  expect(left.file).toBeNull();
  expect([...left.transcript, ...left.comment, ...left.link]).toEqual([]);
  expect(left.call).toMatchObject({ sessionName: "", summaryText: "", localId: "i1" });
  expect(left.call?.deletedAt).toBeDefined();
  expect(left.media[0].localRelPath).toBe("");
  expect(left.other?.summaryText).toBe("Resumen");
  const c1 = left.people.find((p) => p.localId === "c1")!;
  expect(c1.email === "").toBe(kind !== "interview");
  expect(left.projects.find((p) => p.localId === "p1")!.company === "").toBe(kind === "project");

  // El otro PC sigue pudiendo enterarse del borrado.
  const pulled = await o.as.query(api.sync.pull, { since: 0 });
  expect(pulled.interviews.find((i) => i.localId === "i1")?.deletedAt).toBeDefined();
});

test("lo recuperado dentro del plazo no se vacía", async () => {
  const { h, o, storageId, purge } = await prepare();
  await o.as.mutation(api.sync.markDeleted, { kind: "interview", localIds: ["i1"], deletedAt: 1 });
  await h.t.run((ctx) => ctx.db.patch(o.i1, { deletedAt: undefined, purgeAfter: undefined }));
  vi.setSystemTime(Date.now() + PURGE_DELAY_MS + 1);
  await purge();
  expect(await h.t.run(async (ctx) => (await ctx.db.system.get(storageId)) !== null)).toBe(true);
});

test("la web publicada: pantallas, archivos y rutas que no existen", async () => {
  const h = await setup();
  const put = (text: string) => h.t.run((ctx) => ctx.storage.store(new Blob([text])));
  const files = async (mark: string) => [
    { path: "/index.html", storageId: await put(`web ${mark}`), contentType: "text/html" },
    { path: "/assets/a.js", storageId: await put("js"), contentType: "text/javascript" },
  ];
  await h.t.mutation(internal.site.publish, { files: await files("1") });
  await h.t.mutation(internal.site.publish, { files: await files("2") });
  for (const path of ["/", "/i/abc", "/l/token", "/personas"]) {
    expect(await (await h.t.fetch(path)).text()).toBe("web 2");
  }
  expect((await h.t.fetch("/assets/a.js")).headers.get("Cache-Control")).toContain("immutable");
  expect((await h.t.fetch("/assets/no.js")).status).toBe(404);
  expect((await h.t.fetch("/media/" + "z".repeat(43))).status).toBe(404);
});
