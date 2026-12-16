import { open } from 'node:fs/promises'
import { constants } from 'node:fs'
import { join, isAbsolute, dirname, basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { splitSkill, grade } from './text.mjs'
import { requestFor, schedule, sha, runOne } from './run.mjs'

export const sampleDir = fileURLToPath(new URL('../example/', import.meta.url))
export class InputError extends Error {}
const valid = (truth, message) => {
  if (!truth) throw new InputError(message)
}
const has = (a, x) => Array.isArray(a) && a.includes(x)
const obj = (x) => !!x && typeof x === 'object' && !Array.isArray(x)
const bounded = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max
const identifier = (x) => typeof x === 'string' && /^[a-z0-9][a-z0-9._-]{0,79}$/i.test(x)

const routeName = (x) => typeof x === 'string' && /^[a-z0-9@][a-z0-9.@/+_:-]{0,159}$/i.test(x)

async function readInput(directory, name, label = name) {
  const limit = 512 * 1024
  let file
  try {
    file = await open(
      join(directory, name),
      constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0),
    )
    const stat = await file.stat()
    valid(stat.isFile() && stat.size <= limit, label + ' 必须为不超过 512 KiB 的普通文件。')
    const bytes = await file.readFile()
    valid(bytes.length <= limit, label + ' 超过了大小限制。')
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), hash: sha(bytes) }
  } catch (error) {
    if (error instanceof InputError) throw error
    throw new InputError('无法读取 ' + label + '。请检查文件、权限和 UTF-8 编码。')
  } finally {
    await file?.close()
  }
}

export async function loadExperiment(directory = sampleDir, planFile) {
  valid(
    typeof directory === 'string' && isAbsolute(directory),
    '请在插件配置中指定测试目录的绝对路径。',
  )
  const [source, tests] = await Promise.all([
    readInput(directory, 'SKILL.md'),
    readInput(directory, 'cases.json'),
  ])
  let config, skill
  try {
    config = JSON.parse(tests.text)
  } catch {
    throw new InputError('cases.json 格式错误。')
  }
  try {
    skill = splitSkill(source.text)
  } catch (e) {
    throw new InputError(e.message)
  }
  valid(obj(config) && obj(config.model), '请填写 model 配置。')
  const hashes = { skill: source.hash, cases: tests.hash }
  if (planFile !== undefined) {
    valid(typeof planFile === 'string' && isAbsolute(planFile), '需要本地计划文件的绝对路径。')
    const file = await readInput(dirname(planFile), basename(planFile), '实验计划')
    let plan
    try {
      plan = JSON.parse(file.text)
    } catch {
      throw new InputError('实验计划 JSON 格式错误。')
    }
    valid(
      plan?.schema === 1 && plan.skillSha256 === source.hash,
      '计划指纹与 SKILL.md 不一致，请重新导出。',
    )
    valid(
      Array.isArray(config.cases) && plan.caseCount === config.cases.length,
      '计划用例数与 cases.json 不一致。',
    )
    valid(
      bounded(config.maxCalls, 1, 200) && bounded(plan.maxCalls, 1, 200),
      '请检查用例文件和计划中的 maxCalls。',
    )
    for (const k of ['sections', 'repeats', 'noSkill']) config[k] = plan[k]
    // A file from the browser can tighten the local budget, never raise it.
    config.maxCalls = Math.min(config.maxCalls, plan.maxCalls)
    hashes.plan = file.hash
  }
  const { model, sections, repeats, cases, maxCalls, noSkill } = config
  valid(
    routeName(model.provider) &&
      routeName(model.model) &&
      (!('reasoningEffort' in model) || identifier(model.reasoningEffort)),
    '请填写模型目录中的 provider、model 和可选 reasoningEffort。',
  )
  valid(bounded(model.maxTokens, 1, 16384), '每次输出上限必须为 1 到 16384。')
  valid(
    Array.isArray(sections) && sections.length && new Set(sections).size === sections.length,
    '请至少选择一段，不要重复。',
  )
  valid(
    typeof noSkill === 'boolean' && bounded(repeats, 1, 5),
    '请设置 noSkill 开关和 1 至 5 次重复次数。',
  )
  for (const number of sections) {
    valid(bounded(number, 1, skill.sections.length), '段落编号从 1 开始，请对照原文检查。')
    valid(
      !skill.sections[number - 1].locked,
      '第 ' + number + ' 段含敏感或前置约束，不能作为删段候选。',
    )
  }
  valid(!noSkill || !skill.protectBaseline, '存在受保护约束，不能启用无技能组。')
  valid(Array.isArray(cases) && cases.length > 0 && cases.every(obj), '请提供至少一条用例。')
  valid(new Set(cases.map((c) => c.id)).size === cases.length, '测试用例 id 重复。')
  for (const c of cases) {
    valid(
      identifier(c.id) && typeof c.input === 'string' && c.input.trim(),
      '每个用例都需要有效的 id 和非空 input。',
    )
    valid(
      c.covers === undefined ||
        (Array.isArray(c.covers) && c.covers.every((n) => bounded(n, 1, skill.sections.length))),
      'covers 只能引用存在的段落编号。',
    )
    const fields = ['all', 'any', 'none'].filter((k) => k in c)
    valid(
      fields.length &&
        fields.every(
          (k) => Array.isArray(c[k]) && c[k].every((v) => typeof v === 'string' && v.trim()),
        ) &&
        fields.some((k) => c[k].length),
      '每条用例至少要有一个非空的文字检查项。',
    )
  }
  const count = (1 + sections.length + Number(noSkill)) * cases.length * repeats
  valid(
    bounded(maxCalls, 1, 200) && count <= maxCalls,
    '预计 ' + count + ' 次请求，超出预算或 maxCalls 无效。单批上限为 200 次。',
  )
  const planId = sha('dsh-skill-delta/v1/' + Object.values(hashes).join('/')).slice(0, 12)
  return { skill, config, hashes, planId, count, jobs: schedule(config) }
}

export function sectionName(ex, number) {
  if (number === 'none') return '无技能组'
  return (
    '#' +
    number +
    ' ' +
    ex.skill.sections[number - 1].title.replace(/[\p{Cc}\p{Cf}]/gu, '').slice(0, 72)
  )
}

export function showPlan(ex) {
  const { config, jobs, planId } = ex
  const m = config.model
  const versions = 1 + config.sections.length + Number(config.noSkill)
  return [
    'Skill Delta  ·  实验计划 ' + planId + '  ·  尚未调用模型',
    [m.provider, m.model, m.reasoningEffort].filter(Boolean).join(' / '),
    config.cases.length +
      ' 条用例 × ' +
      versions +
      ' 个版本 × ' +
      config.repeats +
      ' 轮 = ' +
      jobs.length +
      ' 次请求',
    '每次至多输出 ' + m.maxTokens + ' tokens，含输入的费用以提供方为准。失败即停止，不重试。',
    ...config.sections.map((n) => {
      const k = config.cases.filter((c) => has(c.covers, n)).length
      return sectionName(ex, n) + '  ·  ' + (k ? k + ' 条针对性用例' : '缺少针对性用例')
    }),
    ...(config.noSkill ? ['额外对照组只发送用例输入。'] : []),
    '运行将发送技能正文及用例输入。请先核对本地文件、敏感信息与不可移除的约束。',
    '确认后在 10 分钟内使用 /skill-delta run ' + planId,
  ].join('\n')
}

export async function execute(llm, ex, signal) {
  const rows = []
  for (const job of ex.jobs) {
    if (signal?.aborted) break
    const row = await runOne(llm, ex.skill, ex.config, job, signal)
    rows.push(row)
    if (row.error) break
  }
  return { hashes: ex.hashes, rows }
}

export function verify(ex, record) {
  valid(
    record?.hashes?.skill === ex.hashes.skill &&
      record.hashes.cases === ex.hashes.cases &&
      record.hashes.plan === ex.hashes.plan,
    '结果与实验文件指纹不一致。',
  )
  valid(Array.isArray(record.rows) && record.rows.length === ex.jobs.length, '请求记录不完整。')
  if (record.model) {
    valid(
      Object.entries(ex.config.model)
        .filter(([k]) => ['provider', 'model', 'reasoningEffort', 'maxTokens'].includes(k))
        .every(([key, value]) => record.model[key] === value),
      '模型配置与计划不一致。',
    )
  }
  for (const [i, job] of ex.jobs.entries()) {
    const row = record.rows[i]
    valid(
      obj(row) &&
        row.id === job.id &&
        row.group === job.group &&
        row.round === job.round &&
        !row.error &&
        typeof row.text === 'string' &&
        row.text.trim(),
      '记录缺失、顺序错误或请求失败。',
    )
    valid(
      row.requestSha256 === sha(JSON.stringify(requestFor(ex.skill, ex.config, job))),
      '请求指纹不匹配。',
    )
    const check = grade(
      ex.config.cases.find((c) => c.id === job.id),
      row.text,
    )
    valid(JSON.stringify(check) === JSON.stringify(row.grade), '重新评分和记录不一致。')
  }
  return summarize(ex, record.rows)
}

export function summarize(ex, rows) {
  const { config } = ex
  const baseline = rows.filter((r) => r.group === 'full')
  const lookup = new Map(rows.map((r) => [[r.round, r.id, r.group].join('/'), r]))
  const result = [...config.sections, ...(config.noSkill ? ['none'] : [])].map((group) => {
    const targeted = config.cases.filter((c) => has(c.covers, group)).map((c) => c.id)
    const pairs = baseline.map((full) => {
      const variant = lookup.get([full.round, full.id, group].join('/'))
      const change = Number(variant.grade.pass) - Number(full.grade.pass)
      return { id: full.id, round: full.round, change, targeted: targeted.includes(full.id) }
    })
    const lost = pairs.filter((p) => p.change < 0)
    const gained = pairs.filter((p) => p.change > 0)
    const label =
      group === 'none'
        ? '无技能对照'
        : !targeted.length
          ? '缺少针对性用例'
          : lost.length && gained.length
            ? '有得有失，逐条复查'
            : lost.length
              ? '观察到退步，建议复测'
              : gained.length
                ? '观察到改善，建议复测'
                : '本轮未观察到变化'
    return {
      group,
      targeted,
      pairs,
      lost,
      gained,
      label,
      pass: rows.filter((r) => r.group === group && r.grade.pass).length,
    }
  })
  const totalTokens = rows.every((r) => Number.isSafeInteger(r.usage?.totalTokens))
    ? rows.reduce((s, r) => s + r.usage.totalTokens, 0)
    : null
  return {
    basePass: baseline.filter((r) => r.grade.pass).length,
    n: baseline.length,
    groups: result,
    totalTokens,
  }
}

export function describe(ex, record) {
  const { basePass, n, groups, totalTokens } = verify(ex, record)
  const ids = (list) => list.map((x) => x.id + (ex.config.repeats > 1 ? '@' + x.round : '')).join(', ')
  return [
    '完整版通过 ' +
      basePass +
      '/' +
      n +
      '  ·  ' +
      record.rows.length +
      ' 次请求' +
      (totalTokens === null ? '' : '  ·  ' + totalTokens + ' tokens'),
    ...groups.map((g) =>
      [
        g.group === 'none' ? '无技能组' : '移除 ' + sectionName(ex, g.group),
        g.pass + '/' + n,
        ...(g.group === 'none' ? [] : [g.label]),
        ...(g.lost.length ? ['退步 ' + ids(g.lost)] : []),
        ...(g.gained.length ? ['改善 ' + ids(g.gained)] : []),
      ].join('  ·  '),
    ),
    '分数仅覆盖预设检查。不会自动修改 Skill。',
  ].join('\n')
}
