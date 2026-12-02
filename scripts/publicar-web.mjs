// Compila la web y la publica en un despliegue de Convex.
//
//   node scripts/publicar-web.mjs NOMBRE-DEL-DESPLIEGUE
//
// Hace falta haber entrado antes con `npx convex login`.

import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { dirname, extname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const deployment = process.argv[2]
if (!/^[a-z]+-[a-z]+-\d+$/.test(deployment ?? '')) throw new Error('Di el despliegue: nombre-animal-123')
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'dist-web')
const url = `https://${deployment}.eu-west-1.convex.cloud`
const node = (file, args, env = {}) =>
  execFileSync(process.execPath, [join(root, 'node_modules', file), ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, ...env } })
const run = (fn, args = {}) => JSON.parse(node('convex/bin/main.js', ['run', fn, JSON.stringify(args), '--deployment', deployment]).trim() || 'null')

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2',
}

node('vite/bin/vite.js', ['build', '--config', 'vite.web.config.ts'], { VITE_CONVEX_URL: url })
const files = []
for (const entry of readdirSync(out, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue
  const full = join(entry.parentPath, entry.name)
  const contentType = TYPES[extname(entry.name)]
  if (!contentType) throw new Error(`Tipo de archivo sin declarar: ${entry.name}`)
  const res = await fetch(run('site:uploadUrl'), { method: 'POST', headers: { 'Content-Type': contentType }, body: readFileSync(full) })
  if (!res.ok) throw new Error(`No se pudo subir ${entry.name}: ${res.status}`)
  files.push({ path: '/' + relative(out, full).replaceAll('\\', '/'), storageId: (await res.json()).storageId, contentType })
}
run('site:publish', { files })
console.log(`Publicada (${files.length} archivos): https://${deployment}.eu-west-1.convex.site`)
