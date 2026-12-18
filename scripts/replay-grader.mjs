// Offline sensitivity check. Run with Node 22+ from the repository root:
// node scripts/replay-grader.mjs
// Reuse the verified answers. No model calls, edits to fixtures or new trials.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { loadExperiment, verify } from '../src/experiment.mjs'
import { grade } from '../src/text.mjs'

const ex = await loadExperiment()
const record = JSON.parse(
  await readFile(new URL('../results/flash-1214.json', import.meta.url), 'utf8'),
)
const original = verify(ex, record)
const tag = '【待认领】'
const ownerSection = 3
const owner = original.groups.find((g) => g.group === ownerSection)
const required = ex.config.cases.filter((c) => c.all.includes(tag))
assert.deepEqual(
  required.map((c) => c.id),
  owner.targeted,
)
assert.deepEqual(owner.targeted, ['export', 'checkout'])

// Only remove the positive requirement for the literal tag. Keep the other
// assertions, including forbidden strings, and the publisher's "covers" labels.
const changed = []
const replay = record.rows.map((row) => {
  const c = ex.config.cases.find((c) => c.id === row.id)
  const relaxed = { ...c, all: c.all.filter((value) => value !== tag) }
  const result = grade(relaxed, row.text)
  if (result.pass !== row.grade.pass) {
    assert.deepEqual(row.grade.missing, [tag])
    assert.equal(result.pass, true)
    changed.push([row.group, row.id, row.round])
  }
  return { group: row.group, pass: result.pass }
})
assert.deepEqual(changed, [
  [ownerSection, 'export', 1],
  [ownerSection, 'checkout', 1],
])
const groups = ['full', ...ex.config.sections]
const scores = groups.map((group) => ({
  group,
  original: record.rows.filter((r) => r.group === group && r.grade.pass).length,
  relaxed: replay.filter((r) => r.group === group && r.pass).length,
  cases: original.n,
}))
assert.equal(record.rows.length, 16)
assert.deepEqual(
  scores.map((s) => [s.original, s.relaxed]),
  [
    [4, 4],
    [2, 2],
    [4, 4],
    [2, 4],
  ],
)
console.table(scores)
console.log('Changed [omitted section, case, round]', changed)
