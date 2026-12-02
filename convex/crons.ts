import { cronJobs } from "convex/server";

import { internal } from "./_generated/api";

const crons = cronJobs();
crons.daily("limpiar archivos y permisos", { hourUTC: 3, minuteUTC: 30 }, internal.media.cleanup, {});
export default crons;
