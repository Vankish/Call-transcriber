import { cronJobs } from "convex/server";

import { internal } from "./_generated/api";

const crons = cronJobs();
crons.daily("limpiar archivos y permisos", { hourUTC: 3, minuteUTC: 30 }, internal.media.cleanup, {});
crons.daily("borrado definitivo", { hourUTC: 3, minuteUTC: 0 }, internal.purge.run, {});
export default crons;
