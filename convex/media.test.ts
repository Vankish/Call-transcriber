import { afterEach, describe, expect, test, vi } from "vitest";

import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { PART_SIZE } from "./media";
import { parseRange, safeMimeType } from "./mediaHttp";
import { setup } from "./test.helpers";

/** Subida por partes al almacén de Convex y reproducción con permiso temporal. */

afterEach(() => {
  vi.useRealTimers();
});

type H = Awaited<ReturnType<typeof setup>>;
type Owner = Awaited<ReturnType<H["owner"]>>;

const store = (h: H, content: Uint8Array | string) =>
  h.t.run((ctx) => ctx.storage.store(new Blob([content as BlobPart])));
const exists = (h: H, id: Id<"_storage">) =>
  h.t.run(async (ctx) => (await ctx.db.system.get(id)) !== null);

/** Sube un archivo de 10 bytes entero. */
const uploadSmall = async (h: H, o: Owner, sha: string, content = "0123456789", extra = {}) => {
  const start = await o.as.mutation(api.media.startUpload, { ...video(sha, 10), ...extra });
  const storageId = await store(h, content);
  await o.as.mutation(api.media.completePart, { mediaId: start.mediaId, partNumber: 1, storageId });
  await o.as.mutation(api.media.complete, { mediaId: start.mediaId });
  return { mediaId: start.mediaId, storageId };
};
const pathOf = (url: string) => new URL(url).pathname;

const SHA_A = "a".repeat(64);
const SHA_B = "b".repeat(64);
const video = (sha256 = SHA_A, bytes = PART_SIZE * 2 + 10) => ({
  interviewLocalId: "i1",
  kind: "video" as const,
  mimeType: "video/webm",
  bytes,
  sha256,
  localRelPath: "Acme/Perfil c1/llamada.webm",
  durationSec: 1800,
});

describe("subida por partes", () => {
  test("empieza, apunta partes, reanuda, cierra y se lee igual", async () => {
    const h = await setup();
    const o = await h.owner();
    const total = PART_SIZE + 10;
    const start = await o.as.mutation(api.media.startUpload, video(SHA_A, total));
    expect(start).toMatchObject({ alreadyUploaded: false, partSize: PART_SIZE, partsDone: [] });
    const mediaId = start.mediaId;
    const signed = await o.as.mutation(api.media.signParts, { mediaId, partNumbers: [1, 2] });
    expect(signed.map((p) => p.partNumber)).toEqual([1, 2]);
    await expect(o.as.mutation(api.media.signParts, { mediaId, partNumbers: [3] })).rejects.toThrow(
      /La parte 3 no existe/,
    );

    const first = new Uint8Array(PART_SIZE).fill(65);
    const s1 = await store(h, first);
    // Un trozo de otro tamaño no vale.
    await expect(
      o.as.mutation(api.media.completePart, { mediaId, partNumber: 2, storageId: s1 }),
    ).rejects.toThrow(/entera/);
    await o.as.mutation(api.media.completePart, { mediaId, partNumber: 1, storageId: s1 });
    await o.as.mutation(api.media.completePart, { mediaId, partNumber: 1, storageId: s1 });
    await expect(o.as.mutation(api.media.complete, { mediaId })).rejects.toThrow(/Faltan partes/);

    const resumed = await o.as.mutation(api.media.startUpload, video(SHA_A, total));
    expect(resumed).toMatchObject({ mediaId, partsDone: [{ partNumber: 1 }] });

    // Reintento: se queda la última y la anterior se borra.
    const s2 = await store(h, "xxxxxxxxxx");
    const s2b = await store(h, "0123456789");
    await o.as.mutation(api.media.completePart, { mediaId, partNumber: 2, storageId: s2 });
    await o.as.mutation(api.media.completePart, { mediaId, partNumber: 2, storageId: s2b });
    expect(await exists(h, s2)).toBe(false);
    await o.as.mutation(api.media.complete, { mediaId });

    const { url } = await o.as.mutation(api.media.playbackUrl, { mediaId });
    const get = (range?: string) => h.t.fetch(pathOf(url), range ? { headers: { Range: range } } : {});
    const a = await get("bytes=0-");
    expect(a.status).toBe(206);
    expect(a.headers.get("Content-Range")).toBe(`bytes 0-${PART_SIZE - 1}/${total}`);
    expect(a.headers.get("Content-Type")).toBe("video/webm");
    const b = await get(`bytes=${PART_SIZE + 2}-${PART_SIZE + 4}`);
    expect(await b.text()).toBe("234");
    expect(await (await get("bytes=-3")).text()).toBe("789");
    expect((await get(`bytes=${total}-`)).status).toBe(416);
    expect((await h.t.fetch("/media/" + "z".repeat(43))).status).toBe(404);
    const log = await h.t.run((ctx) => ctx.db.query("accessLog").collect());
    expect(log).toEqual([expect.objectContaining({ action: "play_media", memberId: o.memberId })]);
  });

  test("un trozo de otro archivo no se puede apuntar como propio", async () => {
    const h = await setup();
    const o = await h.owner();
    const { storageId } = await uploadSmall(h, o, SHA_A);
    const other = await o.as.mutation(api.media.startUpload, video(SHA_B, 10));
    await expect(
      o.as.mutation(api.media.completePart, { mediaId: other.mediaId, partNumber: 1, storageId }),
    ).rejects.toThrow(/otro archivo/);
  });

  test("el mismo archivo en otra llamada reutiliza los trozos, y no se borran mientras alguien los use", async () => {
    vi.useFakeTimers();
    const h = await setup();
    const o = await h.owner();
    const first = await uploadSmall(h, o, SHA_A);
    const elsewhere = await o.as.mutation(api.media.startUpload, { ...video(SHA_A, 10), interviewLocalId: "i2" });
    expect(elsewhere.alreadyUploaded).toBe(true);
    await uploadSmall(h, o, SHA_B); // sustituye en i1
    await h.t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await exists(h, first.storageId)).toBe(true);
    const { url } = await o.as.mutation(api.media.playbackUrl, { mediaId: elsewhere.mediaId });
    expect(await (await h.t.fetch(pathOf(url))).text()).toBe("0123456789");
    await uploadSmall(h, o, "c".repeat(64), "abcdefghij", { interviewLocalId: "i2" });
    await h.t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await exists(h, first.storageId)).toBe(false);
  });

  test("mientras la versión nueva no acaba se ve la anterior", async () => {
    const h = await setup();
    const o = await h.owner();
    const v1 = await uploadSmall(h, o, SHA_A);
    const half = await o.as.mutation(api.media.startUpload, video(SHA_B, 10));
    const v2 = await o.as.mutation(api.media.startUpload, video("c".repeat(64), 10));
    const files = await o.as.query(api.media.listForInterview, { interviewId: o.i1 });
    expect(files.map((f) => f._id)).toEqual([v1.mediaId, v2.mediaId]);
    expect(files.some((f) => f._id === half.mediaId)).toBe(false);
  });

  test("cancelar borra los trozos", async () => {
    vi.useFakeTimers();
    const h = await setup();
    const o = await h.owner();
    const { mediaId } = await o.as.mutation(api.media.startUpload, video(SHA_A, 10));
    const storageId = await store(h, "0123456789");
    await o.as.mutation(api.media.completePart, { mediaId, partNumber: 1, storageId });
    await o.as.mutation(api.media.abort, { mediaId });
    await h.t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(await exists(h, storageId)).toBe(false);
  });

  test("la limpieza borra los trozos que nadie apuntó y respeta los demás", async () => {
    vi.useFakeTimers();
    const h = await setup();
    const o = await h.owner();
    const { storageId } = await uploadSmall(h, o, SHA_A);
    const lost = await store(h, "perdido");
    await h.t.mutation(internal.media.cleanup, {});
    expect(await exists(h, lost)).toBe(true); // reciente: aún podría apuntarse
    vi.setSystemTime(Date.now() + 2 * 24 * 60 * 60 * 1000);
    await h.t.mutation(internal.media.cleanup, {});
    expect(await exists(h, lost)).toBe(false);
    expect(await exists(h, storageId)).toBe(true);
  });

  test("argumentos que no se aceptan", async () => {
    const h = await setup();
    const o = await h.owner();
    await expect(o.as.mutation(api.media.startUpload, { ...video(), sha256: "nope" })).rejects.toThrow(
      /sha256/,
    );
    await expect(
      o.as.mutation(api.media.startUpload, { ...video(), localRelPath: "..\\..\\Windows\\x.webm" }),
    ).rejects.toThrow(/ruta del archivo/);
    await expect(
      o.as.mutation(api.media.startUpload, { ...video(), localRelPath: "C:\\x.webm" }),
    ).rejects.toThrow(/ruta del archivo/);
    await expect(
      o.as.mutation(api.media.startUpload, { ...video(), interviewLocalId: "no-subida" }),
    ).rejects.toThrow(/sincronízala primero/);
  });
});

test("una subida abandonada se retira y sus trozos se borran", async () => {
  vi.useFakeTimers();
  const h = await setup();
  const o = await h.owner();
  const { mediaId } = await o.as.mutation(api.media.startUpload, video(SHA_A, PART_SIZE + 10));
  const storageId = await store(h, "0123456789");
  await o.as.mutation(api.media.completePart, { mediaId, partNumber: 2, storageId });
  vi.setSystemTime(Date.now() + 15 * 24 * 60 * 60 * 1000);
  await h.t.mutation(internal.media.cleanup, {});
  await h.t.finishAllScheduledFunctions(vi.runAllTimers);
  expect(await exists(h, storageId)).toBe(false);
  expect(await o.as.query(api.media.listForInterview, { interviewId: o.i1 })).toEqual([]);
});

test("volver a una versión ya subida cancela la que iba a medias", async () => {
  const h = await setup();
  const o = await h.owner();
  const v1 = await uploadSmall(h, o, SHA_A);
  await o.as.mutation(api.media.startUpload, video(SHA_B, 10));
  await o.as.mutation(api.media.startUpload, video(SHA_A, 10));
  const files = await o.as.query(api.media.listForInterview, { interviewId: o.i1 });
  expect(files.map((f) => f._id)).toEqual([v1.mediaId]);
});

test("pedir trozos sin parar se corta", async () => {
  const h = await setup();
  const o = await h.owner();
  const { mediaId } = await uploadSmall(h, o, SHA_A);
  const { url } = await o.as.mutation(api.media.playbackUrl, { mediaId });
  let last = 0;
  for (let i = 0; i < 260 && last !== 429; i++) last = (await h.t.fetch(pathOf(url))).status;
  expect(last).toBe(429);
});

describe("permisos de archivos", () => {
  const uploaded = async () => {
    const h = await setup();
    const o = await h.owner();
    return { h, o, ...(await uploadSmall(h, o, SHA_A)) };
  };

  test("un coach de otro proyecto no reproduce ni sube", async () => {
    const { h, o, mediaId } = await uploaded();
    const coach = await h.invited(o.as, "coach@example.com", "coach", [o.p2]);
    await expect(coach.as.mutation(api.media.playbackUrl, { mediaId })).rejects.toThrow(/No existe/);
    await expect(coach.as.mutation(api.media.signParts, { mediaId, partNumbers: [1] })).rejects.toThrow(
      /No existe/,
    );
  });

  test("un coach del proyecto reproduce pero no sube, y al quitarle el acceso se corta", async () => {
    const { h, o, mediaId, storageId } = await uploaded();
    const coach = await h.invited(o.as, "coach@example.com", "coach", [o.p1]);
    const { url } = await coach.as.mutation(api.media.playbackUrl, { mediaId });
    expect((await h.t.fetch(pathOf(url))).status).toBe(200);
    await expect(
      coach.as.mutation(api.media.completePart, { mediaId, partNumber: 1, storageId }),
    ).rejects.toThrow(/no cambiarlo/);
    await h.t.run(async (ctx) => {
      const m = (await ctx.db.query("member").collect()).find((x) => x.userId === coach.userId)!;
      await ctx.db.patch(m._id, { status: "disabled" });
    });
    expect((await h.t.fetch(pathOf(url))).status).toBe(404);
  });

  test("enlace de cliente: se ve sin sesión; al revocarlo se corta lo que ya estaba abierto", async () => {
    const { h, o, mediaId } = await uploaded();
    const { url, shareLinkId } = await o.as.mutation(api.share.create, { interviewId: o.i1, label: "C" });
    const shareToken = url.split("/l/")[1];
    const play = await h.t.mutation(api.media.playbackUrl, { mediaId, shareToken });
    expect((await h.t.fetch(pathOf(play.url))).status).toBe(200);

    const other = await o.as.mutation(api.share.create, { interviewId: o.i2, label: "Otro" });
    await expect(
      h.t.mutation(api.media.playbackUrl, { mediaId, shareToken: other.url.split("/l/")[1] }),
    ).rejects.toThrow(/No existe/);

    await o.as.mutation(api.share.revoke, { shareLinkId });
    expect((await h.t.fetch(pathOf(play.url))).status).toBe(404);
    await expect(h.t.mutation(api.media.playbackUrl, { mediaId, shareToken })).rejects.toThrow(/No existe/);
    await expect(h.t.mutation(api.media.playbackUrl, { mediaId })).rejects.toThrow(/Inicia sesión/);
  });

  test("el permiso caduca a la hora", async () => {
    vi.useFakeTimers();
    const { h, o, mediaId } = await uploaded();
    const { url, expiresAt } = await o.as.mutation(api.media.playbackUrl, { mediaId });
    vi.setSystemTime(expiresAt + 1);
    expect((await h.t.fetch(pathOf(url))).status).toBe(404);
  });
});

describe("servir trozos", () => {
  test("cabecera Range", () => {
    expect(parseRange("bytes=0-")).toEqual({ start: 0, end: null });
    expect(parseRange("bytes=5-9")).toEqual({ start: 5, end: 9 });
    expect(parseRange("bytes=-7")).toEqual({ start: -7, end: null });
    expect(parseRange("bytes=9-5")).toBeNull();
    expect(parseRange("bytes=-")).toBeNull();
    expect(parseRange(null)).toBeNull();
  });
  test("solo audio y vídeo: nada que el navegador ejecute", () => {
    expect(safeMimeType("video/webm;codecs=vp9,opus")).toBe("video/webm;codecs=vp9,opus");
    expect(safeMimeType("text/html")).toBe("application/octet-stream");
  });
});
