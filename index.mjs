import { readFile } from 'node:fs/promises'
import {
  loadExperiment,
  InputError,
  showPlan,
  execute,
  describe,
  sectionName,
} from './src/experiment.mjs'

export const name = 'skill-delta'
export const inject = ['commands', 'llm']
const fail = (text) => ({ kind: 'error', text })
const ok = (text) => ({ kind: 'success', text })
const help =
  '用 /skill-delta sample 离线回放内置实测。用 /skill-delta 查看计划，再按提示确认运行。用 /skill-delta last 重新查看摘要。用 /skill-delta show <用例 id> <段号或 none> [轮次] 查看最近一次对照。原文会进入本次会话的命令记录。'

export function apply(ctx, config = {}) {
  const plans = new WeakMap()
  const latest = new WeakMap()
  const busy = new WeakSet()
  ctx.commands.register({
    name,
    description: '用相同的测试用例逐段检查 Skill。默认只预览计划。',
    input: { hint: 'sample | plan | run <计划编号> | last | show <用例 id> <段号> [轮次]' },
    recordInput: false,
    async handler({ agent, rawInput, signal }) {
      if (busy.has(agent)) return fail('当前会话正在执行另一项实验，请等它完成。')
      const [action = 'plan', ...args] = rawInput.trim().split(/\s+/).filter(Boolean)
      if (action === 'help') return ok(help)
      if (action === 'last' && !args.length) {
        const record = latest.get(agent)
        return record ? ok(record.report) : fail('当前会话没有可查看的完整实验。')
      }
      if (action === 'show') {
        const record = latest.get(agent)
        if (!record) return fail('当前会话没有可查看的完整实验。')
        if (![2, 3].includes(args.length)) return fail(help)
        const group = args[1] === 'none' ? 'none' : Number(args[1])
        const pick = (g) =>
          record.rows.find((r) => r.group === g && r.id === args[0] && r.round === Number(args[2] ?? 1))
        const a = pick('full'),
          b = pick(group)
        if (!a || !b) return fail('找不到这组用例、段落与轮次。')
        const view = (row) => {
          const { pass, missing, forbidden, anyMissing } = row.grade
          const details = [
            missing.length ? '缺少 ' + missing.join('、') : '',
            forbidden.length ? '不应出现 ' + forbidden.join('、') : '',
            anyMissing.length ? '未命中任一项 ' + anyMissing.join('、') : '',
          ].filter(Boolean)
          return (
            (pass ? '通过' : '未通过') +
            '\n' +
            row.text +
            (details.length ? '\n' + details.join('，') : '')
          )
        }
        return ok(
          '计划 ' +
            record.planId +
            ' · ' +
            a.id +
            ' · 第 ' +
            a.round +
            ' 轮\n完整版 · ' +
            view(a) +
            '\n\n' +
            (group === 'none' ? '无技能' : '移除 ' + record.names[group]) +
            ' · ' +
            view(b),
        )
      }
      if (
        !(
          (['plan', 'sample'].includes(action) && !args.length) ||
          (action === 'run' && args.length === 1)
        )
      )
        return fail(help)
      busy.add(agent)
      try {
        const keep = (ex, record, report) => {
          const names = Object.fromEntries(ex.config.sections.map((i) => [i, sectionName(ex, i)]))
          latest.set(agent, { planId: ex.planId, rows: record.rows, report, names })
          return ok(report)
        }
        if (action === 'sample') {
          const sample = await loadExperiment()
          const record = JSON.parse(
            await readFile(new URL('./results/flash-1214.json', import.meta.url), 'utf8'),
          )
          const summary = describe(sample, record)
          return keep(
            sample,
            record,
            '离线回放 · 内置周报样例 · 本次未调用模型。以下用量来自原始实测。\n' +
              summary +
              '\n查看原文请用 /skill-delta show conversion 1',
          )
        }
        const ex = await loadExperiment(config.directory, config.planFile)
        if (action === 'plan') {
          plans.set(agent, { id: ex.planId, until: Date.now() + 600000 })
          return ok(showPlan(ex))
        }
        const prior = plans.get(agent)
        plans.delete(agent)
        if (!prior || prior.until <= Date.now() || args[0] !== prior.id || ex.planId !== prior.id) {
          return fail('请在当前会话重新执行 /skill-delta 核对文件和预算。本次未调用模型。')
        }
        if (signal?.aborted) return fail('已取消。')
        const { provider, model } = ex.config.model
        const catalog = await ctx.llm.listModels(provider)
        if (!catalog.some((item) => item.id === model))
          return fail('当前 DSH 模型目录中没有指定模型。请检查登录状态和模型设置。')
        const record = await execute(ctx.llm, ex, signal)
        const problem = record.rows.at(-1)?.error
        if (problem || record.rows.length !== ex.count) {
          return fail(
            '实验已停止，已尝试 ' +
              record.rows.length +
              '/' +
              ex.count +
              ' 次。' +
              (problem || 'ABORTED') +
              '。未把未完成的请求计为失败用例。',
          )
        }
        const report = describe(ex, record)
        return keep(ex, record, report + '\n\n' + help)
      } catch (e) {
        return fail(e instanceof InputError ? e.message : '无法完成实验。请核对模型连接和插件配置。')
      } finally {
        busy.delete(agent)
      }
    },
  })
}
