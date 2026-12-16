// Skill Delta · 独立验证 DSH 的技能注册表。只使用本脚本生成的临时样例。
// node test/scope-probe.mjs <能够解析 @deepseek-ai/dsh-skill 的目录>
import { createRequire } from 'node:module'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile, mkdir, rm } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'

const requireFromHost = createRequire(resolve(process.argv[2] ?? '.', 'package.json'))
const pick = (name) => import(requireFromHost.resolve('@deepseek-ai/' + name))
const version = requireFromHost('@deepseek-ai/dsh-skill/package.json').version
const { Context } = await pick('cordis')
const { SkillRegistry } = await pick('dsh-skill')
const { createScope } = await pick('dsh-scope')
const files = await pick('dsh-skill-filesystem')
const root = await mkdtemp(join(tmpdir(), 'skill-delta-probe-'))
const dir = join(root, 'examples')
const name = 'weekly-update'
const path = join(dir, name, 'SKILL.md')
const description = '根据记录生成周报'
const withoutDate = '## 进度\n列出已完成的事项。'
const full = withoutDate + '\n\n## 日期\n日期统一为 YYYY-MM-DD。'
const source = ['---', 'name: ' + name, 'description: ' + description, '---', full, ''].join('\n')
const ctx = new Context()
const handles = []
try {
  await mkdir(join(dir, name), { recursive: true })
  await writeFile(path, source, { flag: 'wx' })
  handles.push(await ctx.plugin(SkillRegistry))
  handles.push(
    await ctx.plugin(files, {
      includeDefaultRoots: false,
      customSkillDirs: [dir],
      dshHome: root,
      agentsHome: root,
    }),
  )
  const read = async (scope) => (await ctx.skills.get(name, { scope, cwd: root }))?.content.trim()
  assert.deepEqual(
    (await ctx.skills.list({ cwd: root })).map((s) => s.name),
    [name],
  )
  assert.equal(await read(), full)
  const left = {},
    right = {}
  async function mount(key, content, id) {
    const scope = createScope(ctx, key)
    handles.push(scope)
    await scope.ctx.plugin({
      name: id,
      inject: ['skills'],
      apply(inner) {
        inner.skills.register({ name, description, source: 'runtime', content })
      },
    })
  }
  await mount(left, full, 'delta-full')
  await mount(right, withoutDate, 'delta-no-date')
  for (let n = 0; n < 10; n++) {
    assert.deepEqual(await Promise.all([read(left), read(right), read()]), [full, withoutDate, full])
  }
  await handles.pop().dispose()
  assert.deepEqual(await Promise.all([read(left), read()]), [full, full])
  await handles.pop().dispose()
  assert.equal(await read(), full)
  assert.equal(await readFile(path, 'utf8'), source)
  console.log(
    JSON.stringify({
      version,
      concurrentReadRounds: 10,
      globalUnchanged: true,
      scopesDisposed: true,
      fileUnchanged: true,
      modelCalls: 0,
    }),
  )
} finally {
  try {
    for (const handle of handles.reverse()) await handle.dispose()
  } finally {
    await rm(root, { recursive: true, force: true })
  }
}
