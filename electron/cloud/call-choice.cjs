// ── Qué llamadas van a la nube ───────────────────────────────────────────────
//
// Las grabadas desde que existe esta opción suben solas; las de antes se quedan
// en el PC. El botón de cada llamada cambia eso en los dos sentidos. Se guarda
// aparte de la marca de sincronizado porque es una decisión del usuario sobre
// este PC: no depende de la cuenta y no se puede perder al cambiar de sesión.

const { writeJsonAtomic, readJson } = require('./upload-queue.cjs')
const { isoToMs } = require('./sync-map.cjs')

async function createCallChoice({ storeFile, now = () => Date.now() }) {
  const saved = await readJson(storeFile)
  const state = saved?.version === 1 && Number.isFinite(saved.since)
    ? { ...saved, calls: saved.calls || {} }
    : { version: 1, since: now(), calls: {} }
  const save = () => writeJsonAtomic(storeFile, state)
  if (state !== saved) await save()

  const explicit = (id) => state.calls[String(id)]
  const isNew = (iv) => isoToMs(iv.createdAt, 0) >= state.since

  return {
    explicit,
    /** `isUp`: si ya está arriba. Sin una orden expresa nunca se quita nada: si este archivo se pierde, la nube no se vacía. */
    wants: (iv, isUp = false) => explicit(iv.id) ?? (isNew(iv) || isUp),
    /** Las grabaciones solo suben si la llamada es nueva o se pidió a mano. */
    wantsMedia: (iv) => explicit(iv.id) ?? isNew(iv),
    async set(ids, wanted) {
      for (const id of ids) state.calls[String(id)] = !!wanted
      await save()
    },
    snapshot: () => ({ since: state.since, calls: { ...state.calls } }),
  }
}

module.exports = { createCallChoice }
