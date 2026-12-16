// Static release assets. Only this repository's public, synthetic example is bundled.
import { readFile, writeFile } from 'node:fs/promises'
import { loadExperiment, verify } from '../src/experiment.mjs'

const root = new URL('../', import.meta.url)
const read = (name) => readFile(new URL(name, root), 'utf8')
const snapshot = {
  source: await read('example/SKILL.md'),
  config: JSON.parse(await read('example/cases.json')),
  record: JSON.parse(await read('results/flash-1214.json')),
}
verify(await loadExperiment(), snapshot.record)
const inline = (data) =>
  JSON.stringify(data)
    .replaceAll('<', '\\u003c')
    .replaceAll('\u2028', '\\u2028')
    .replaceAll('\u2029', '\\u2029')
const script = [
  '"use strict";',
  'const snapshot=' + inline(snapshot) + ';',
  (await read('src/text.mjs')).replaceAll('export function', 'function'),
  await read('web/report.js'),
].join('\n')
if (/<\/script/i.test(script)) throw Error('Unsafe inline script content')
const page = (await read('web/report.html')).replace('/* DELTA_SCRIPT */', () => script)
const client = (await read('web/client-entry.js')).replace(/['"]__SKILL_DELTA_OFFLINE_PAGE__['"]/, () =>
  inline(page),
)
if (!client.includes('const snapshot=')) throw Error('Missing report placeholder')
for (const [name, contents] of [
  ['demo.html', page],
  ['client.js', client],
]) {
  if (process.argv.includes('--check')) {
    if ((await read(name)) !== contents)
      throw Error('Out-of-date asset: ' + name + '. Run npm run demo:build')
  } else await writeFile(new URL(name, root), contents)
}
