import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";

/** La web de coaches y clientes, en la misma dirección que el resto (.convex.site). */
export const serveSite = httpAction(async (ctx, request) => {
  const file = await ctx.runQuery(internal.site.fileFor, { path: new URL(request.url).pathname });
  const blob = file && (await ctx.storage.get(file.storageId));
  if (!file || !blob) {
    return new Response("No existe", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
  const cloud = process.env.CONVEX_CLOUD_URL ?? "";
  return new Response(blob, {
    headers: {
      "Content-Type": file.contentType,
      // Los de assets llevan el hash en el nombre; index.html dice cuáles tocan.
      "Cache-Control": file.path.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "X-Robots-Tag": "noindex, nofollow",
      "Content-Security-Policy": [
        "default-src 'self'",
        `connect-src 'self' ${cloud} ${cloud.replace(/^http/, "ws")}`,
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data:",
        "object-src 'none'",
        "base-uri 'none'",
        "frame-ancestors 'none'",
      ].join("; "),
    },
  });
});
