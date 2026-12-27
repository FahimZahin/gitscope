// The build manifest identifies the static import graph of each HTML entry.
// Lazy-loaded panels do not count toward this initial-JavaScript budget.
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'

const manifest = JSON.parse(readFileSync('dist/.vite/manifest.json', 'utf8'))
const files = new Set()
const visited = new Set()
function visit(key) {
  if (visited.has(key)) return
  visited.add(key)
  const chunk = manifest[key]
  if (!chunk) throw new Error('Invalid build manifest: missing import ' + key)
  if (chunk.file.endsWith('.js')) files.add(chunk.file)
  for (const dependency of chunk.imports ?? []) visit(dependency)
}

const entries = Object.keys(manifest).filter(key => manifest[key].isEntry)
if (!entries.length) throw new Error('No entry point in build manifest')
for (const entry of entries) visit(entry)
if (!files.size) throw new Error('No initial JavaScript found')

let rawBytes = 0, gzipBytes = 0
for (const file of files) {
  const bytes = readFileSync('dist/' + file)
  rawBytes += bytes.length
  gzipBytes += gzipSync(bytes).length
}
const rawLimit = 550 * 1024
const gzipLimit = 180 * 1024
console.log(`Initial JS: ${(rawBytes / 1024).toFixed(1)} KiB raw / ${(gzipBytes / 1024).toFixed(1)} KiB gzip across ${files.size} files`)
if (rawBytes > rawLimit || gzipBytes > gzipLimit) {
  throw new Error('Initial JavaScript bundle exceeds 550 KiB raw or 180 KiB gzip')
}
console.log('Initial bundle performance budget passed.')
