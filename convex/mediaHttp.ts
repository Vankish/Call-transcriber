import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";
import { sha256Hex } from "./shareToken";

/**
 * `GET /media/<token>`: sirve un audio o vídeo a trozos, como lo piden los
 * reproductores (cabecera Range). Cada respuesta llega como mucho hasta el final
 * de un trozo de 8 MB; el reproductor pide el siguiente solo. Responder menos de
 * lo pedido es válido en HTTP, y evita el tope de 100 MiB por respuesta.
 */

// La dirección la abre un navegador: un tipo como text/html ejecutaría código
// en el dominio donde se inicia sesión.
export const safeMimeType = (mimeType: string) =>
  /^(audio|video)\/[a-z0-9.+-]+(;\s*codecs="?[a-z0-9.,\s_-]+"?)?$/i.test(mimeType)
    ? mimeType
    : "application/octet-stream";

/** null: cabecera que no se entiende (se ignora, como manda HTTP). */
export const parseRange = (header: string | null): { start: number; end: number | null } | null => {
  const m = /^bytes=(\d*)-(\d*)$/.exec(header?.trim() ?? "");
  if (m === null || (m[1] === "" && m[2] === "")) return null;
  if (m[1] === "") return { start: -Number(m[2]), end: null };
  const start = Number(m[1]);
  const end = m[2] === "" ? null : Number(m[2]);
  return end !== null && end < start ? null : { start, end };
};

export const serveMedia = httpAction(async (ctx, request) => {
  const base = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "private, no-store",
    "Accept-Ranges": "bytes",
  };
  const deny = (status: number, headers: Record<string, string> = {}) =>
    new Response(null, { status, headers: { ...base, ...headers } });

  const token = new URL(request.url).pathname.slice("/media/".length);
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return deny(404);
  const header = request.headers.get("Range");
  if (/^bytes=-0+$/.test(header?.trim() ?? "")) return deny(416);
  const range = parseRange(header);
  const found = await ctx.runMutation(internal.media.partForTicket, {
    tokenHash: await sha256Hex(token),
    start: range?.start ?? 0,
  });
  if (found === null) return deny(404);
  if (found === "rate_limited") return deny(429, { "Retry-After": "30" });
  if (found.start >= found.bytes) return deny(416, { "Content-Range": `bytes */${found.bytes}` });
  const blob = found.storageId === null ? null : await ctx.storage.get(found.storageId);
  if (blob === null) return deny(404);

  const last = Math.min(found.partStart + blob.size - 1, range?.end ?? Infinity);
  const whole = range === null && blob.size === found.bytes;
  const body = blob.slice(found.start - found.partStart, last + 1 - found.partStart);
  return new Response(body, {
    status: whole ? 200 : 206,
    headers: {
      ...base,
      "Content-Type": safeMimeType(found.mimeType),
      ...(whole ? {} : { "Content-Range": `bytes ${found.start}-${last}/${found.bytes}` }),
    },
  });
});
