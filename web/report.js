const el = (id) => document.getElementById(id)
const add = (parent, tag, content, cls) => {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (content !== undefined) e.textContent = content
  parent.append(e)
  return e
}
const { source, config, record } = snapshot
const skill = splitSkill(source)
const defs = skill.sections.map((s, i) => ({
  title: s.title,
  txt: s.body.split('\n').slice(1).join('\n').trim(),
  blurb: [
    '两条指标记录都保留了起止值，却没有算出相差几个百分点。要让周报直接回答“变了多少”，建议先保留这一段。',
    '本轮只检查数字、关键词和标记。没有一条用例专门判断语气，所以分数相同也无法推断这一段可删。',
    '两条缺少负责人的记录仍能读懂，但都丢了【待认领】。如果下游依赖这个标记做筛选，建议先保留这一段。',
  ][i],
  tag: ['观察到退步', '未覆盖语气', '观察到退步'][i],
  note: ['两条记录涉及百分比变化', '本轮未评价语言风格', '两条记录缺少负责人'][i],
}))
const tasks = config.cases
const getRow = (i, group) => record.rows.find((r) => r.id === tasks[i].id && r.group === group)
const groups = ['full', ...config.sections]
const outputs = groups.map((g) => tasks.map((c, k) => getRow(k, g).text))
const scores = outputs.map((arr) => arr.map((s, i) => grade(tasks[i], s)))
const passed = (i) => scores[i].filter((x) => x.pass).length
const diff = (i) => passed(i + 1) - passed(0),
  severity = (d) => (d < 0 ? 'neg' : d > 0 ? 'pos' : '')
const sign = (d) => (d > 0 ? '+' + d : d < 0 ? '−' + -d : '±0')
const summarizeCheck = (c) =>
  [
    '需包含 ' + c.all.join('、'),
    c.any?.length ? '方向词至少一个（' + c.any.join('、') + '）' : '',
    c.none?.length ? '不能出现 ' + c.none.join('、') : '',
  ]
    .filter(Boolean)
    .join('。') + '。'
let selected = 0,
  which = 0
function showPlan(on) {
  el('example').hidden = on
  el('plan').hidden = !on
  el('exampleBtn').setAttribute('aria-pressed', String(!on))
  el('planBtn').setAttribute('aria-pressed', String(on))
  window.scrollTo(0, 0)
}
el('exampleBtn').onclick = () => showPlan(false)
el('planBtn').onclick = () => showPlan(true)
el('goto').onclick = () => {
  showPlan(true)
  el('open').focus()
}
function answer() {
  Array.from(el('samples').children).forEach((b, i) =>
    b.setAttribute('aria-pressed', String(i === which)),
  )
  el('inp').textContent = '原始记录　' + tasks[which].input
  el('rule').textContent = '检查规则　' + summarizeCheck(tasks[which])
  el('answers').replaceChildren()
  ;[0, selected + 1].forEach((groupIndex, i) => {
    const status = scores[groupIndex][which],
      pass = status.pass
    const article = add(el('answers'), 'article', undefined, pass ? '' : 'fail')
    const row = add(article, 'div', undefined, 'topline')
    add(row, 'span', i ? '移除该段' : '完整版本', 'rowname')
    add(row, 'span', pass ? '通过' : '未通过', pass ? 'label pos' : 'label neg')
    add(article, 'p', outputs[groupIndex][which])
    if (!pass) {
      const errors = [
        status.missing.length ? '缺少 ' + status.missing.join('、') : '',
        status.forbidden.length ? '多出 ' + status.forbidden.join('、') : '',
        status.anyMissing.length ? '未命中方向词' : '',
      ]
      add(article, 'small', errors.filter(Boolean).join('，'), 'neg')
    }
    const usage = getRow(which, groups[groupIndex]).usage
    add(
      article,
      'small',
      '输入 ' + usage.inputTokens + ' · 输出 ' + usage.outputTokens + ' tokens',
      'usage',
    )
  })
}
function render(i) {
  selected = i
  which = [0, 3, 2][i]
  const d = diff(i)
  Array.from(el('choices').children).forEach((b, j) => b.setAttribute('aria-pressed', String(j === i)))
  el('detailTitle').textContent = '暂时移除「' + defs[i].title + '」'
  el('removed').textContent = defs[i].txt
  el('tag').textContent = defs[i].tag
  el('tag').className = 'label ' + severity(d)
  el('explain').textContent = defs[i].blurb
  const score = el('score')
  score.replaceChildren()
  ;[0, i + 1].forEach((idx, j) => {
    const n = passed(idx),
      line = add(score, 'div', undefined, 'rate')
    add(line, 'span', j ? '移除后' : '完整版')
    const bar = add(line, 'div', undefined, 'bar')
    bar.setAttribute('aria-hidden', 'true')
    scores[idx].forEach((out) => add(bar, 'i', '', out.pass ? 'fill' : j ? 'down' : ''))
    add(line, 'span', n + '/' + tasks.length, 'digits')
  })
  add(
    score,
    'span',
    d === 0 ? '通过数不变' : (d > 0 ? '多通过 ' : '少通过 ') + Math.abs(d) + ' 条',
    'change ' + severity(d),
  )
  el('samples').replaceChildren()
  tasks.forEach((task, k) => {
    const b = add(
      el('samples'),
      'button',
      task.name + (scores[0][k].pass !== scores[i + 1][k].pass ? ' · 变化' : ''),
    )
    b.onclick = () => {
      which = k
      answer()
    }
  })
  answer()
}
defs.forEach((s, i) => {
  const btn = add(el('choices'), 'button', undefined, 'section'),
    row = add(btn, 'div', undefined, 'topline'),
    left = add(row, 'span')
  add(left, 'span', '0' + (i + 1), 'id')
  add(left, 'b', s.title)
  add(row, 'span', sign(diff(i)) + ' 条', 'delta ' + severity(diff(i)))
  add(btn, 'small', s.note)
  btn.onclick = () => render(i)
})
render(0)
el('source').textContent = source
const usageOf = (k) => record.rows.reduce((sum, row) => sum + row.usage[k], 0).toLocaleString('en-US')
el('usageLine').textContent =
  '共 ' +
  record.rows.length +
  ' 次独立请求，输入 ' +
  usageOf('inputTokens') +
  '、输出 ' +
  usageOf('outputTokens') +
  '，合计 ' +
  usageOf('totalTokens') +
  ' tokens。'
function download(filename, value) {
  const a = document.createElement('a'),
    blob = new Blob([JSON.stringify(value, null, 2) + '\n'], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  a.download = filename
  a.href = url
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
el('record').onclick = () => download('flash-1214.json', record)

let plan = null,
  epoch = 0
for (const n of [1, 2, 3, 4, 5, 10, 20]) el('count').add(new Option(String(n), String(n)))
for (const n of [1, 2, 3, 4, 5]) el('repeat').add(new Option(String(n), String(n)))
el('count').value = '4'
el('repeat').value = '1'
const showMessage = (m) => {
  el('message').hidden = !m
  el('message').textContent = m
}
function settings() {
  const sections = Array.from(el('sections').querySelectorAll('input:checked:not(:disabled)'), (i) =>
    Number(i.value),
  )
  const noSkill = el('none').checked && !el('none').disabled
  const count = Number(el('count').value),
    repeats = Number(el('repeat').value)
  const variants = 1 + sections.length + Number(noSkill)
  return { sections, noSkill, count, repeats, variants, requests: variants * count * repeats }
}
function recalc() {
  const { sections, noSkill, count, repeats, variants, requests } = settings()
  el('cost').textContent = plan ? requests : '—'
  el('formula').textContent = plan
    ? count + ' 条用例 × ' + variants + ' 个版本 × ' + repeats + ' 轮'
    : '请先加载技能文件'
  el('variant').textContent = plan
    ? '完整版 + ' + sections.length + ' 个删段版' + (noSkill ? ' + 无技能组' : '')
    : ''
  const blocked = !plan || !sections.length || requests > 200
  el('warning').textContent = !plan
    ? ''
    : !sections.length
      ? '至少选择一段，才能导出计划。'
      : requests > 200
        ? '超过插件单批 200 次上限，请减少用例、段落或轮次。'
        : requests > 20
          ? '建议先用少量记录筛选，确认后再扩大范围。'
          : '导出不会发起请求，模型费用取决于实际用量。'
  el('save').disabled = blocked
}
function clearPlan() {
  plan = null
  el('filename').textContent = ''
  el('fileHint').textContent = ''
  el('sections').replaceChildren()
  el('none').disabled = true
  el('none').checked = false
  showMessage('')
  recalc()
}
async function populate(file) {
  const token = ++epoch
  clearPlan()
  try {
    if (file && !/\.(md|markdown)$/i.test(file.name))
      throw new Error('请选择扩展名为 .md 或 .markdown 的文件。')
    if (file && file.size > 512 * 1024) throw new Error('文件大于 512 KiB，请先精简。')
    const bytes = file ? new Uint8Array(await file.arrayBuffer()) : new TextEncoder().encode(source)
    let decoded
    try {
      decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    } catch {
      throw new Error('请用 UTF-8 编码保存技能文件。')
    }
    const parsed = splitSkill(decoded)
    if (!globalThis.crypto?.subtle)
      throw new Error('当前浏览器不支持本地文件指纹，请使用较新版本的浏览器。')
    const digest = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (n) =>
      n.toString(16).padStart(2, '0'),
    ).join('')
    if (token !== epoch) return
    plan = { skillSha256: digest }
    el('filename').textContent = file ? file.name : 'weekly-update / SKILL.md · 内置样例'
    const locked = parsed.sections.filter((x) => x.locked).length
    el('fileHint').textContent =
      parsed.sections.length +
      ' 个二级标题，' +
      locked +
      ' 段受保护。文件指纹 ' +
      digest.slice(0, 10) +
      '…'
    el('none').disabled = parsed.protectBaseline
    el('baselineHint').hidden = !parsed.protectBaseline
    for (const section of parsed.sections) {
      const row = add(el('sections'), 'label', undefined, 'choice'),
        box = add(row, 'input')
      box.type = 'checkbox'
      box.value = String(section.number)
      box.disabled = section.locked
      box.checked = !file && !section.locked
      box.onchange = recalc
      add(row, 'span', section.number + '. ' + section.title)
      add(row, 'small', section.locked ? '保留' : '第 ' + section.line + ' 行')
    }
    if (!file) {
      el('count').value = '4'
      el('repeat').value = '1'
    }
    recalc()
  } catch (error) {
    if (token !== epoch) return
    clearPlan()
    el('baselineHint').hidden = true
    showMessage(error.message)
  }
}
el('open').onclick = () => el('file').click()
el('reset').onclick = () => populate(null)
el('file').onchange = (event) => {
  const file = event.target.files[0]
  event.target.value = ''
  if (file) populate(file)
}
for (const id of ['count', 'repeat', 'none']) el(id).onchange = recalc
el('save').onclick = () => {
  if (!plan || el('save').disabled) return
  const { sections, noSkill, count, repeats, requests } = settings()
  download('skill-delta-plan.json', {
    schema: 1,
    skillSha256: plan.skillSha256,
    sections,
    noSkill,
    caseCount: count,
    repeats,
    maxCalls: requests,
  })
}
populate(null)
