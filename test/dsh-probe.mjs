// Optional host integration check, offline. Run with a DSH installation directory.
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import * as plugin from '../index.mjs'
import { sha } from '../src/run.mjs'
import { loadExperiment } from '../src/experiment.mjs'

const req = createRequire(resolve(process.argv[2] ?? '.', 'package.json'))
const pkg = (key) => import(req.resolve('@deepseek-ai/' + key))
const { Context } = await pkg('cordis')
const { LlmRuntime, LlmAdapter } = await pkg('dsh-llm')
const { CommandRuntime } = await pkg('dsh-commands')
const version = req('@deepseek-ai/dsh-commands/package.json').version
const ctx = new Context(),
  handles = [],
  events = []
const agent = { session: { append: (type, data) => events.push({ type, data }) } }
const ex = await loadExperiment()
const record = JSON.parse(await readFile(new URL('../results/flash-1214.json', import.meta.url)))
let calls = 0
// The provider never contacts a network. Verify the exact projection sent
// through the installed version of the DSH model runtime, then stream the
// captured public text back to the registered command.
class OfflineAdapter extends LlmAdapter {
  async listModels(provider) {
    return [{ provider, id: ex.config.model.model, name: 'Offline replay' }]
  }
  async resolveModel(provider, id) {
    return {
      provider,
      id,
      name: 'Offline replay',
      reasoning: { efforts: [{ id: 'high', name: 'High' }] },
    }
  }
  async *stream({ provider, model, reasoningEffort, maxTokens, system, messages, tools, signal }) {
    const row = record.rows[calls++]
    assert.equal(signal.aborted, false)
    assert.equal(tools?.length || 0, 0)
    assert.equal(
      sha(JSON.stringify({ provider, model, reasoningEffort, maxTokens, system, messages })),
      row.requestSha256,
    )
    yield { type: 'block-start', index: 0, blockType: 'text' }
    yield { type: 'text-delta', index: 0, text: row.text }
    yield { type: 'block-end', index: 0, block: { type: 'text', text: row.text } }
    yield { type: 'usage', usage: row.usage }
    yield { type: 'finish', reason: { kind: 'stop' } }
  }
}
const execute = async (line) =>
  (await ctx.commands.execute(agent, line, [], new AbortController().signal)).result
try {
  handles.push(await ctx.plugin(CommandRuntime))
  handles.push(await ctx.plugin(LlmRuntime))
  handles.push(
    await ctx.plugin({
      name: 'delta-replay',
      inject: ['llm'],
      apply(c) {
        c.llm.registerAdapter([ex.config.model.provider], new OfflineAdapter())
      },
    }),
  )
  handles.push(await ctx.plugin(plugin))
  assert(ctx.commands.list(agent).some((c) => c.name === 'skill-delta'))
  assert.equal((await execute('/skill-delta run ' + ex.planId)).kind, 'error')
  const first = await execute('/skill-delta')
  assert.equal(first.kind, 'success', first.text)
  assert(first.text.includes(ex.planId))
  assert.equal(calls, 0)
  const summary = await execute('/skill-delta run ' + ex.planId)
  assert.equal(summary.kind, 'success', summary.text)
  assert.match(summary.text, /3503 tokens/)
  assert.equal(calls, 16)
  const pair = await execute('/skill-delta show conversion 1')
  assert.equal(pair.kind, 'success', pair.text)
  assert(pair.text.includes(record.rows[0].text) && pair.text.includes(record.rows[1].text))
  assert.equal((await execute('/skill-delta run ' + ex.planId)).kind, 'error')
  assert.equal(events.filter((x) => x.type === 'command/done').length, 5)
  assert(events.filter((x) => x.type === 'command/run').every((x) => !('args' in x.data)))
  await handles.pop().dispose()
  assert(!ctx.commands.find(agent, 'skill-delta'))
  console.log(
    JSON.stringify({ version, commands: 5, offlineReplay: calls, networkCalls: 0, unloaded: true }),
  )
} finally {
  for (const h of handles.reverse()) await h.dispose()
}
