import { resolve } from 'node:path'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { loadExperiment, describe, showPlan, sampleDir, InputError } from './src/experiment.mjs'

const [action = 'plan', folder, result, ...extra] = process.argv.slice(2)
const usage =
  'node cli.mjs plan [目录 [计划.json]]\nnode cli.mjs verify [目录 结果.json]\nnode cli.mjs patch [目录 [计划.json]]'
try {
  if (extra.length || !['plan', 'verify', 'patch'].includes(action)) throw new InputError(usage)
  const dir = folder ? resolve(folder) : sampleDir
  const planFile = action !== 'verify' && result ? resolve(result) : undefined
  const ex = await loadExperiment(dir, planFile)
  if (action === 'plan') console.log(showPlan(ex).split('\n').slice(0, -1).join('\n'))
  if (action === 'verify') {
    const file = result || new URL('./results/flash-1214.json', import.meta.url)
    const record = JSON.parse(await readFile(file, 'utf8'))
    console.log(describe(ex, record))
  }
  if (action === 'patch') {
    const entry = fileURLToPath(new URL('./index.mjs', import.meta.url))
    console.log(
      '- insert:\n    - id: skill-delta\n      name: ' +
        JSON.stringify(entry) +
        '\n      config:\n        directory: ' +
        JSON.stringify(dir) +
        (planFile ? '\n        planFile: ' + JSON.stringify(planFile) : ''),
    )
  }
} catch (error) {
  console.error(error instanceof InputError ? error.message : '请检查结果文件的路径和格式。')
  process.exitCode = 1
}
