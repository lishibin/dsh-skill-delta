// Validate a generated market file with the actual host module, offline.
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
const req = createRequire(resolve(process.argv[2] ?? '.', 'package.json'))
const { parseMarketIndex, marketInstallTarget } = await import(
  req.resolve('@deepseek-ai/dsh-plugin-market-index')
)
const marketUrl = 'https://raw.githubusercontent.com/lishibin/dsh-skill-delta/main/market.json'
const market = parseMarketIndex(
  JSON.parse(await readFile(process.argv[3] || 'market.json', 'utf8')),
  marketUrl,
)
assert.equal(market.plugins.length, 1)
const [plugin] = market.plugins
assert.equal(plugin.name, 'dsh-skill-delta')
const target = marketInstallTarget(plugin.name, plugin.versions[0])
assert.match(target.spec, /^git\+https:\/\/github\.com\/lishibin\/dsh-skill-delta\.git#[0-9a-f]{40}$/)
console.log(req('@deepseek-ai/dsh-plugin-market-index/package.json').version, target.spec)
