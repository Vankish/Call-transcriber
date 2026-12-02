import { httpRouter } from "convex/server";

import { auth } from "./auth";
import { serveMedia } from "./mediaHttp";
import { serveSite } from "./siteHttp";

const http = httpRouter();

// Rutas de Convex Auth: inicio y vuelta de Google (/api/auth/...) y las claves
// públicas con las que se comprueba la sesión (/.well-known/...).
auth.addHttpRoutes(http);

// Audio y vídeo, con permiso temporal (ver mediaHttp.ts).
http.route({ pathPrefix: "/media/", method: "GET", handler: serveMedia });

// Lo demás es la web. Las rutas más largas de arriba mandan sobre esta.
http.route({ pathPrefix: "/", method: "GET", handler: serveSite });

export default http;
