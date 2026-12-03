// ── Cuenta de este PC ────────────────────────────────────────────────────────
//
// Para compartir un enlace no hace falta que nadie se registre: la primera vez,
// la app crea sola una cuenta con un correo que no existe y una contraseña al
// azar. Se guarda cifrada (safeStorage) para volver a entrar si caduca la sesión;
// se escribe ANTES de crear la cuenta, para no dejar arriba una sin llave.

const crypto = require('node:crypto')
const fsp = require('node:fs/promises')
const path = require('node:path')

const DOMAIN = '@pc.call-transcriber.invalid' // .invalid: nadie puede tener ese correo
const isDeviceEmail = (email) => typeof email === 'string' && email.endsWith(DOMAIN)

function createDeviceAccount({ storeFile, safeStorage, url, session, log = { warn() {} } }) {
  let running = null

  async function read() {
    let blob
    try { blob = await fsp.readFile(storeFile) } catch { return null }
    // Si está pero no se puede leer, no se pisa: sería perder el acceso a lo ya subido.
    const all = JSON.parse(safeStorage.decryptString(blob))
    return all?.[url] ? { all, own: all[url] } : { all, own: null }
  }

  async function connect() {
    if (session.status().state === 'signed-in') return
    if (!safeStorage?.isEncryptionAvailable?.()) {
      throw Object.assign(new Error('este PC no puede guardar la cuenta cifrada'), { code: 'failed' })
    }
    const saved = await read()
    let own = saved?.own
    if (!own) {
      own = { email: `${crypto.randomUUID()}${DOMAIN}`, password: crypto.randomBytes(32).toString('base64url') }
      await fsp.mkdir(path.dirname(storeFile), { recursive: true })
      const tmp = `${storeFile}.tmp`
      await fsp.writeFile(tmp, safeStorage.encryptString(JSON.stringify({ ...(saved?.all || {}), [url]: own })))
      await fsp.rename(tmp, storeFile)
    } else {
      try { await session.signInWithPassword({ ...own, flow: 'signIn' }); return } catch (err) {
        // Guardada pero nunca llegó a crearse (se cortó la red): se crea ahora.
        if (session.status().error !== 'invalid-credentials') throw err
      }
    }
    await session.signInWithPassword({ ...own, flow: 'signUp', name: 'Call Transcriber' })
  }

  return {
    /** Entra si no hay sesión; de una en una. */
    ensure: () => {
      if (!running) running = connect().catch((err) => { log.warn(`[nube] cuenta de este PC: ${err.message}`); throw err }).finally(() => { running = null })
      return running
    },
  }
}

module.exports = { createDeviceAccount, isDeviceEmail }
