import { createHash } from 'node:crypto'
import { grade, promptBody } from './text.mjs'

export const sha = (content) => createHash('sha256').update(content).digest('hex')

export function schedule(config) {
  const groups = ['full', ...config.sections, ...(config.noSkill ? ['none'] : [])]
  const jobs = []
  for (let round = 1; round <= config.repeats; round++) {
    for (const [i, c] of config.cases.entries()) {
      // Cyclic counterbalancing. The example sees each group once per position.
      const offset = (i + round - 1) % groups.length
      for (const group of [...groups.slice(offset), ...groups.slice(0, offset)]) {
        jobs.push({ id: c.id, round, group })
      }
    }
  }
  return jobs
}

export function requestFor(skill, config, job) {
  const c = config.cases.find((c) => c.id === job.id)
  if (!c) throw new Error('找不到对应的测试记录。')
  const { provider, model, reasoningEffort, maxTokens } = config.model
  const system = promptBody(skill, job.group)
  return {
    provider,
    model,
    ...(reasoningEffort ? { reasoningEffort } : {}),
    maxTokens,
    ...(system ? { system } : {}),
    messages: [{ role: 'user', content: [{ type: 'text', text: c.input }] }],
  }
}

export function failureCode(value) {
  return typeof value === 'string' && /^[A-Z][A-Z_\d]{1,60}$/.test(value) ? value : 'REQUEST_FAILED'
}

export async function runOne(llm, skill, config, job, signal) {
  const request = requestFor(skill, config, job)
  const test = config.cases.find((c) => c.id === job.id)
  const entry = { ...job, requestSha256: sha(JSON.stringify(request)) }
  const start = Date.now()
  const timeout = AbortSignal.timeout(60000)
  const combined = signal ? AbortSignal.any([timeout, signal]) : timeout
  let text = '',
    error = 'INCOMPLETE',
    usage
  try {
    combined.throwIfAborted()
    for await (const chunk of llm.stream({ ...request, signal: combined })) {
      if (chunk.type === 'text-delta') text += chunk.text
      if (chunk.type === 'usage') {
        usage = {}
        for (const key of [
          'inputTokens',
          'outputTokens',
          'cacheReadTokens',
          'cacheWriteTokens',
          'reasoningTokens',
          'totalTokens',
        ]) {
          if (Number.isSafeInteger(chunk.usage[key]) && chunk.usage[key] >= 0)
            usage[key] = chunk.usage[key]
        }
      }
      if (chunk.type === 'finish') {
        error =
          chunk.reason.kind === 'stop'
            ? null
            : failureCode(
                chunk.reason.failure?.code ?? chunk.reason.kind.toUpperCase().replaceAll('-', '_'),
              )
        break
      }
    }
  } catch (e) {
    error = failureCode(e?.code)
  }
  if (timeout.aborted) error = 'TIMEOUT'
  if (signal?.aborted) error = 'ABORTED'
  if (!error && !text.trim()) error = 'EMPTY_RESPONSE'
  const meta = { ...entry, ms: Date.now() - start, ...(usage ? { usage } : {}) }
  if (error) return { ...meta, error }
  return { ...meta, text, grade: grade(test, text) }
}
