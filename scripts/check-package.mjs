// Offline checks for a local npm pack archive. No installation or lifecycle scripts.
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { resolve } from 'node:path'

const pkg = JSON.parse(await readFile('package.json', 'utf8'))
const file = resolve(process.argv[2] || 'dist/' + pkg.name + '-' + pkg.version + '.tgz')
const entries = execFileSync('tar', ['-tzf', file], { encoding: 'utf8' }).trim().split('\n')
assert.equal(new Set(entries).size, entries.length)
const files = entries
  .map((name) => {
    assert(name.startsWith('package/') && !name.includes('..'))
    return name.slice('package/'.length)
  })
  .sort()
const required = [
  'LICENSE',
  'README.md',
  'README.en.md',
  'package.json',
  'icon.svg',
  'index.mjs',
  'client.js',
  'cli.mjs',
  'demo.html',
  'cordis.patch.yml',
  'src/text.mjs',
  'src/experiment.mjs',
  'src/run.mjs',
  'example/SKILL.md',
  'example/cases.json',
  'results/flash-1214.json',
]
assert.deepEqual(files, required.sort())
for (const name of files) {
  const bytes = execFileSync('tar', ['-xOzf', file, 'package/' + name])
  assert((await readFile(name)).equals(bytes), 'Archive differs from source: ' + name)
}
const digest = createHash('sha256')
  .update(await readFile(file))
  .digest('hex')
console.log(files.length + ' matching files, SHA-256 ' + digest)
