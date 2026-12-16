import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { apply } from '../index.mjs'
import { splitSkill, promptBody, grade } from '../src/text.mjs'
import { loadExperiment, verify, execute, summarize, showPlan, sampleDir } from '../src/experiment.mjs'
import { requestFor, schedule, runOne, sha } from '../src/run.mjs'
const source = await readFile(join(sampleDir, 'SKILL.md'), 'utf8')
const ex = await loadExperiment()
const real = JSON.parse(await readFile(new URL('../results/flash-1214.json', import.meta.url)))
async function fixture(t, config = ex.config, body = source) {
  const root = await mkdtemp(join(tmpdir(), 'delta-spec-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  await writeFile(join(root, 'SKILL.md'), body)
  await writeFile(join(root, 'cases.json'), JSON.stringify(config))
  return root
}
function handler(llm, config) {
  let definition
  apply(
    {
      commands: {
        register(d) {
          definition = d
        },
      },
      llm,
    },
    config,
  )
  assert.equal(definition.name, 'skill-delta')
  assert.equal(definition.recordInput, false)
  const who = {}
  return (rawInput, agent = who, signal = new AbortController().signal) =>
    definition.handler({ rawInput, agent, signal })
}
test('原始实测可重建，合计 3503 tokens，保留不同覆盖情况', () => {
  const result = verify(ex, real)
  assert.equal(result.totalTokens, 3503)
  assert.deepEqual([result.basePass, ...result.groups.map((g) => g.pass)], [4, 2, 4, 2])
  assert.deepEqual(
    result.groups.map((g) => g.lost.map((x) => x.id)),
    [['conversion', 'refund'], [], ['export', 'checkout']],
  )
  assert.deepEqual(
    result.groups.map((g) => g.targeted.length),
    [2, 0, 2],
  )
  assert.match(result.groups[1].label, /缺少/)
  assert(!showPlan(ex).includes(ex.config.cases[0].input))
})
test('摘要和演示页用的样例、检查逻辑与源数据同步', async () => {
  const html = await readFile(new URL('../demo.html', import.meta.url), 'utf8')
  const embedded = JSON.parse(/const snapshot=(.+);\n/.exec(html)[1])
  assert.deepEqual(embedded, { source, config: ex.config, record: real })
  const shared = await readFile(new URL('../src/text.mjs', import.meta.url), 'utf8')
  assert(html.includes(shared.replaceAll('export function', 'function')))
})
test('YAML、长围栏、波浪线、CRLF、同名标题与嵌套标题', () => {
  const tick = String.fromCharCode(96).repeat(3)
  const input = [
    '\uFEFF---',
    '## hidden',
    '---',
    'Intro',
    '## Test',
    '### sub',
    tick + '',
    '## fence',
    tick,
    '~~~~',
    '## nope',
    '~~~',
    '## still hidden',
    '~~~~',
    '## Test',
    'Yep',
  ].join('\r\n')
  const s = splitSkill(input)
  assert.equal(s.prelude, 'Intro')
  assert.deepEqual(
    s.sections.map((s) => s.line),
    [5, 15],
  )
  assert.equal(promptBody(s, 1), 'Intro\n\n## Test\nYep')
  assert.match(promptBody(s, 2), /## still hidden/)
  assert.throws(() => splitSkill('---\n## X'), /元数据/)
  assert.throws(() => splitSkill('## X\n~~~'), /围栏/)
  assert.throws(() => splitSkill('### Foo'), /二级标题/)
  assert.throws(() => splitSkill('## X\n'.repeat(101)), /100/)
})
test('受保护段落不能被直接移除或被无技能组间接移除', () => {
  const s = splitSkill('preface\n## Notes\n先获得用户确认\n## Other\nFormatting.')
  assert.throws(() => promptBody(s, 'none'))
  assert.throws(() => promptBody(s, 1))
  assert.match(promptBody(s, 2), /确认/)
  assert.equal(promptBody(ex.skill, 'none'), '')
  assert.throws(() => promptBody(splitSkill('Never share secrets.\n## Notes\nplain'), 'none'))
})
test('检查项兼容全角数字及空格，6 不匹配 16 或 0.6', () => {
  const c = ex.config.cases[0]
  assert(grade(c, '林晓　提升 ６ 个百分点。').pass)
  for (const t of [
    '林晓提升16个百分点',
    '林晓提升0.6个百分点',
    '下降 6 个百分点，林晓',
    '林晓提升 6 个百分点【待认领】',
    '林晓上升6%',
  ])
    assert(!grade(c, t).pass)
})
test('每个组都在四个顺序位置各出现一次，重复轮与无技能组计数正确', () => {
  for (const g of ['full', 1, 2, 3])
    assert.equal(
      new Set(ex.jobs.map((j, i) => (j.group === g ? i % 4 : null)).filter((x) => x !== null)).size,
      4,
    )
  const c = { ...ex.config, repeats: 2, noSkill: true }
  const jobs = schedule(c)
  assert.equal(jobs.length, 40)
  assert.equal(jobs[39].round, 2)
  const request = requestFor(
    ex.skill,
    c,
    jobs.find((x) => x.group === 'none'),
  )
  assert(!('system' in request))
  assert(!('tools' in request))
  assert.equal(request.messages.length, 1)
})
test('拒绝错误预算、重复编号、未知段落、空规则与保护项', async (t) => {
  for (const override of [
    { maxCalls: 15 },
    { sections: [2, 2] },
    { sections: [4] },
    { sections: ['full'] },
    { noSkill: 'true' },
    { repeats: 0 },
    { cases: [{ id: 'x', input: 'a' }] },
    { cases: [ex.config.cases[0], ex.config.cases[0]] },
  ]) {
    const root = await fixture(t, { ...ex.config, ...override })
    await assert.rejects(loadExperiment(root))
  }
  const protectedPath = await fixture(t, ex.config, source.replace('指标口径', 'Safety'))
  await assert.rejects(loadExperiment(protectedPath), /约束/)
})
test('网页导出计划只覆盖实验规模，检查用例数和文件指纹，不能替换路由', async (t) => {
  const dir = await fixture(t),
    file = join(dir, 'plan.json')
  const plan = {
    schema: 1,
    skillSha256: sha(source),
    caseCount: 4,
    sections: [1],
    noSkill: false,
    repeats: 1,
    maxCalls: 8,
    model: { provider: 'test' },
  }
  await writeFile(file, JSON.stringify(plan))
  const actual = await loadExperiment(dir, file)
  assert.equal(actual.count, 8)
  assert.equal(actual.config.model.provider, ex.config.model.provider)
  assert.notEqual(actual.planId, (await loadExperiment(dir)).planId)
  for (const change of [{ caseCount: 99 }, { skillSha256: 'abc' }, { maxCalls: 7 }]) {
    await writeFile(file, JSON.stringify({ ...plan, ...change }))
    await assert.rejects(loadExperiment(dir, file))
  }
})
test('实测文件有残缺、错序、请求指纹变化或评分不一致时拒绝汇总', () => {
  for (const edit of [
    (r) => r.rows.pop(),
    (r) => r.rows.reverse(),
    (r) => (r.rows[0].requestSha256 = 'x'),
    (r) => (r.rows[0].text = ''),
    (r) => (r.rows[0].grade.pass = false),
    (r) => (r.model.model = 'different'),
  ]) {
    const record = structuredClone(real)
    edit(record)
    assert.throws(() => verify(ex, record))
  }
})
test('总分相同时仍显示不同用例的退步和改善', () => {
  const rows = structuredClone(real.rows)
  rows.find((r) => r.group === 'full' && r.id === 'export').grade.pass = false
  rows.find((r) => r.group === 1 && r.id === 'refund').grade.pass = true
  const {
    basePass,
    groups: [g],
  } = summarize(ex, rows)
  assert.equal(g.pass, basePass)
  assert.equal(g.gained.length, 1)
  assert.equal(g.lost.length, 1)
  assert.match(g.label, /有得有失/)
})
test('模型流只接收文本和计数，不记录内部推理和协议元数据', async () => {
  const row = await runOne(
    {
      async *stream() {
        yield { type: 'reasoning-delta', text: 'fake-trace' }
        yield { type: 'text-delta', text: '林晓提升 6 个百分点' }
        yield { type: 'usage', usage: { totalTokens: 2, extra: 'fake-trace' } }
        yield { type: 'finish', reason: { kind: 'stop' }, replayState: 'fake-trace' }
      },
    },
    ex.skill,
    ex.config,
    ex.jobs[0],
  )
  assert.equal(row.grade.pass, true)
  assert.doesNotMatch(JSON.stringify(row), /fake-trace/)
})
test('模型错误、空回复和输出截断均不产生分数，且不再发请求', async () => {
  for (const reason of [
    { kind: 'error', failure: { code: 'QUOTA', message: 'private text' } },
    { kind: 'max-tokens' },
    { kind: 'stop' },
    { kind: 'aborted' },
  ]) {
    let requests = 0
    const result = await execute(
      {
        async *stream() {
          requests++
          yield { type: 'finish', reason }
        },
      },
      ex,
    )
    assert.equal(requests, 1)
    assert(result.rows[0].error)
    assert.equal(result.rows[0].grade, undefined)
    assert.doesNotMatch(JSON.stringify(result), /private text/)
  }
  const ctrl = new AbortController()
  ctrl.abort()
  assert.equal((await execute({}, ex, ctrl.signal)).rows.length, 0)
})
test('取消进行中的请求时不再继续，清空不完整结果', async () => {
  const ctrl = new AbortController()
  const result = await execute(
    {
      async *stream() {
        yield { type: 'text-delta', text: 'a' }
        ctrl.abort()
        yield { type: 'finish', reason: { kind: 'stop' } }
      },
    },
    ex,
    ctrl.signal,
  )
  assert.equal(result.rows.length, 1)
  assert.equal(result.rows[0].error, 'ABORTED')
  assert.equal(result.rows[0].text, undefined)
})
test('离线样例独立于自定义文件、模型和其他会话', async () => {
  const run = handler({}, { directory: '/not-available' })
  assert.match((await run(' sample')).text, /3503 tokens/)
  assert.match((await run(' show conversion 1')).text, /6个百分点/)
  assert.equal((await run('show conversion 1', {})).kind, 'error')
})
test('仅同一会话可确认，计划只能用一次，预览和非法参数不查询模型', async () => {
  let checks = 0
  const run = handler({
    async listModels() {
      checks++
      return []
    },
  })
  const confirm = 'run ' + ex.planId
  assert.equal((await run(confirm)).kind, 'error')
  assert.match((await run('')).text, /16 次请求/)
  assert.equal((await run(confirm, {})).kind, 'error')
  assert.equal((await run('run ../../test invalid')).kind, 'error')
  assert.equal(checks, 0)
  assert.match((await run(confirm)).text, /目录/)
  assert.equal((await run(confirm)).kind, 'error')
  assert.equal(checks, 1)
})
test('预览后源文本被改动，禁止按旧编号发请求', async (t) => {
  const dir = await fixture(t),
    initial = await loadExperiment(dir)
  const run = handler({}, { directory: dir })
  assert.equal((await run('plan')).kind, 'success')
  await writeFile(join(dir, 'SKILL.md'), source + '\n')
  assert.match((await run('run ' + initial.planId)).text, /重新执行/)
})
test('并发确认同一计划也只能执行一次，回放逐条匹配请求', async () => {
  let count = 0
  const run = handler({
    async listModels() {
      return [{ id: ex.config.model.model }]
    },
    async *stream({ signal, ...request }) {
      const row = real.rows[count++]
      assert.equal(sha(JSON.stringify(request)), row.requestSha256)
      yield { type: 'text-delta', text: row.text }
      yield { type: 'usage', usage: row.usage }
      yield { type: 'finish', reason: { kind: 'stop' } }
    },
  })
  await run('plan')
  const responses = await Promise.all([run('run ' + ex.planId), run('run ' + ex.planId)])
  assert.deepEqual(
    responses.map((r) => r.kind),
    ['success', 'error'],
  )
  assert.equal(count, 16)
  assert.match(responses[0].text, /3503 tokens/)
  assert.equal((await run('show checkout 3')).kind, 'success')
  assert.equal((await run('run ' + ex.planId)).kind, 'error')
})
test('计划可以收紧本地用量，但不会提升 cases.json 给定的预算', async (t) => {
  const dir = await fixture(t),
    file = join(dir, 'plan.json')
  const plan = {
    schema: 1,
    skillSha256: sha(source),
    caseCount: 4,
    sections: [1, 2, 3],
    noSkill: false,
    repeats: 2,
    maxCalls: 32,
  }
  await writeFile(file, JSON.stringify(plan))
  await assert.rejects(loadExperiment(dir, file), /超出预算/)
  await writeFile(file, JSON.stringify({ ...plan, sections: [1], maxCalls: 16 }))
  assert.equal((await loadExperiment(dir, file)).count, 16)
})
test('模型名允许命名空间和版本后缀，拒绝控制字符', async (t) => {
  const model = { ...ex.config.model, provider: 'local-route', model: 'example/sample:7b' }
  const dir = await fixture(t, { ...ex.config, model })
  assert.deepEqual((await loadExperiment(dir)).config.model, model)
  const bad = await fixture(t, { ...ex.config, model: { ...model, model: 'example\r\ninvalid' } })
  await assert.rejects(loadExperiment(bad), /模型目录/)
})
test('离线摘要可再次打开，原文对照会列出未满足的文字规则', async () => {
  const run = handler({})
  assert.equal((await run('last')).kind, 'error')
  const report = await run('sample')
  assert.equal((await run('last')).text, report.text)
  assert.match(report.text, /指标口径/)
  const diff = await run('show conversion 1')
  assert.match(diff.text, /缺少 6个百分点/)
  assert.match(diff.text, /指标口径/)
  assert.equal((await run('show conversion 99')).kind, 'error')
})
test('过期的计划不能发起模型请求', async (t) => {
  const now = Date.now
  let elapsed = 0,
    called = false
  t.mock.method(Date, 'now', () => now() + elapsed)
  const run = handler({
    listModels() {
      called = true
    },
  })
  await run('plan')
  elapsed = 600001
  assert.match((await run('run ' + ex.planId)).text, /重新执行/)
  assert.equal(called, false)
})
test('展示命令与静态报告分离，客户端代码不允许主动请求模型', async () => {
  const page = await readFile(new URL('../demo.html', import.meta.url), 'utf8')
  const client = await readFile(new URL('../client.js', import.meta.url), 'utf8')
  const source = await readFile(new URL('../web/client-entry.js', import.meta.url), 'utf8')
  assert.match(page, /connect-src 'none'/)
  assert.match(client, /command\/executed/)
  assert.match(source, /allow-scripts allow-downloads/)
  assert.doesNotMatch(
    source,
    /allow-same-origin|innerHTML\s*=|ctx\.llm|fetch\(|\.remote\.commands\.execute/,
  )
})
