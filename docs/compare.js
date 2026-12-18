// All answers and check results come from the verified v0.1.0 run in sample.js.
const byId = (id) => document.getElementById(id)
const english = new URLSearchParams(location.search).get('lang') === 'en'
const t = (zh, en) => (english ? en : zh)
const labels = ['Percentage points', 'Tone', 'Owner tag']
const rules = [
  'For two percentages, state the direction and the difference in percentage points using numerals.',
  'Keep the wording concise and natural. Avoid a long introduction.',
  'If no owner is named, end the update with the exact tag 【待认领】 (unassigned).',
]
const names = ['Conversion', 'Refunds', 'Export', 'Checkout']
// Reading aids only. Scoring always uses the original Chinese, including the exact tag.
const inputs = [
  'Trial conversion rose from 40% to 46%. Owner: Lin Xiao.',
  'Refunds fell from 7% to 5%. Owner: Zhou Yuan.',
  'Export timeout fixed. Review pending. No owner provided.',
  'Checkout integration testing is complete. No owner assigned.',
]
const translations = {
  conversion: [
    'Trial conversion rose from 40% to 46%, up 6 percentage points. Owner: Lin Xiao.',
    'Trial conversion rose from 40% to 46%. Owner: Lin Xiao.',
    'Trial conversion rose from 40% to 46%, an increase of 6 percentage points. Owner: Lin Xiao.',
    'Trial conversion under Lin Xiao rose from 40% to 46%, up 6 percentage points.',
  ],
  refund: [
    'Refunds fell from 7% to 5%, down 2 percentage points. Owner: Zhou Yuan.',
    'Refunds fell from 7% to 5%. Owner: Zhou Yuan.',
    'Refunds under Zhou Yuan fell from 7% to 5%, down 2 percentage points.',
    'Refunds fell from 7% to 5%, down 2 percentage points. Owner: Zhou Yuan.',
  ],
  export: [
    'Export timeout fixed. Review pending. 【Unassigned】',
    'Export timeout fixed. Review pending. 【Unassigned】',
    'Export timeout issue resolved. Review to be arranged. 【Unassigned】',
    'Export timeout issue resolved. Review pending. No owner assigned yet.',
  ],
  checkout: [
    'Completed integration testing for checkout. 【Unassigned】',
    'Checkout integration testing complete. 【Unassigned】',
    'Completed checkout integration testing. 【Unassigned】',
    'Checkout integration testing is complete. No owner assigned.',
  ],
}
const explanations = [
  t(
    '起止值都在，回答却漏了“6个百分点”。',
    'The answer kept both rates but left out the six-point increase.',
  ),
  t(
    '退款率从 7% 降至 5%，删段版漏了“2个百分点”。',
    'The answer kept both rates but left out the two-point decrease.',
  ),
  t(
    '模型提到了负责人暂缺。按【待认领】筛选时，这条记录会被漏掉。',
    'The answer conveys that there is no owner. A filter for the exact tag would miss it.',
  ),
  t(
    '模型仍然知道负责人暂缺，却没有写出可供筛选的【待认领】。',
    'The answer still says the owner is unknown, but a filter for 【待认领】 would miss it.',
  ),
]
if (english) {
  document.documentElement.lang = 'en'
  document.title = 'Skill Delta · What changes when you cut a section of SKILL.md?'
  document.querySelectorAll('[data-en]').forEach((e) => (e.textContent = e.dataset.en))
  byId('language').textContent = '中文'
  byId('language').lang = 'zh-CN'
  byId('market').href = 'https://dshopen.org/plugins/dsh-skill-delta/'
  byId('setup').href =
    'https://github.com/lishibin/dsh-skill-delta/blob/main/README.en.md#use-your-own-skill'
}

const element = (tag, text, cls) => {
  const node = document.createElement(tag)
  if (text) node.textContent = text
  if (cls) node.className = cls
  return node
}
const { sections, cases, rows } = sample
const row = (group, i) => rows.find((r) => r.group === group && r.id === cases[i].id)
const defaults = [0, 3, 3]
let section = 0
let selected = 0

function makeButton(parent, click) {
  const b = element('button')
  b.type = 'button'
  b.addEventListener('click', click)
  byId(parent).append(b)
  return b
}
const choices = sections.map((s, i) => {
  const b = makeButton('sections', () => select(i, defaults[i]))
  const name = element('span', t(s.title, labels[i]), 'name')
  const result = element('span', s.pass + '/' + cases.length, 'fraction')
  const score = element('span', '', 'score')
  const dots = element('span', '', 'dots')
  dots.setAttribute('aria-hidden', 'true')
  cases.forEach((c, k) => {
    dots.append(element('i', '', row(s.number, k).pass ? 'ok' : 'miss'))
  })
  score.append(dots, result)
  b.append(name, score)
  return b
})
const examples = cases.map((c, i) => {
  const b = makeButton('cases', () => select(section, i))
  b.textContent = t(c.name, names[i])
  return b
})
function answer(r, full, missing) {
  const article = element('article', '', r.pass ? 'pass' : 'fail')
  const head = element('h3', full ? t('完整版', 'Full skill') : t('移除该段后', 'Section omitted'))
  head.append(element('span', r.pass ? t('✓ 通过', '✓ Pass') : t('× 未通过', '× Fail')))
  const response = element('p')
  response.lang = 'zh-CN'
  const term = missing[0]
  const offset = full && term ? r.text.indexOf(term) : -1
  if (offset < 0) response.textContent = r.text
  else
    response.append(r.text.slice(0, offset), element('mark', term), r.text.slice(offset + term.length))
  article.append(head, response)
  if (english) article.append(element('div', translations[r.id][full ? 0 : r.group], 'translation'))
  if (r.missing.length)
    article.append(element('span', t('缺少 ', 'Missing ') + r.missing.join('、'), 'missing'))
  return article
}
function render() {
  const s = sections[section]
  const c = cases[selected]
  const baseline = row('full', selected)
  const variant = row(s.number, selected)
  choices.forEach((b, i) => b.setAttribute('aria-pressed', String(i === section)))
  examples.forEach((b, i) => b.setAttribute('aria-pressed', String(i === selected)))
  byId('title').textContent = t('移除「' + s.title + '」', 'Without ' + labels[section].toLowerCase())
  byId('rule').textContent = t(s.rule, rules[section])
  byId('change').textContent =
    t('通过数 ', 'Passes ') + cases.length + '/' + cases.length + ' → ' + s.pass + '/' + cases.length
  byId('change').className = s.pass < cases.length ? 'down' : ''
  byId('input').textContent = c.input
  if (english) {
    const hint = element('span', inputs[selected], 'translation')
    hint.lang = 'en'
    byId('input').append(hint)
  }
  byId('answers').replaceChildren(answer(baseline, true, variant.missing), answer(variant, false, []))
  byId('note').textContent =
    section === 1
      ? t(
          '4 条都通过了，但这批检查没有评价语气。分数持平不能证明这一段可以删。',
          'All four cases passed, but none tests tone. An unchanged score cannot tell you whether this rule matters.',
        )
      : variant.pass
        ? t(
            '两版都满足这条用例的文字检查。试试' +
              (section === 0 ? '“转付费率”或“退款率”。' : '“导出超时”或“付款页”。'),
            'Both versions pass this check. Try ' +
              (section === 0 ? 'Conversion or Refunds.' : 'Export or Checkout.'),
          )
        : explanations[selected]
  const list = (items) => items.join(t('、', ', '))
  byId('checks').textContent =
    [
      t('必须包含 ', 'Require all of ') + list(c.all),
      c.any?.length ? t('至少包含一项 ', 'Require one of ') + list(c.any) : '',
      c.none?.length ? t('不得包含 ', 'Exclude ') + list(c.none) : '',
    ]
      .filter(Boolean)
      .join(t('。', '. ')) + t('。', '.')
  byId('language').href = (english ? './' : '?lang=en') + '#s' + s.number + '-' + c.id
  byId('manual').hidden = true
  byId('notice').textContent = ''
}
function select(s, k) {
  section = s
  selected = k
  const hash = '#s' + sections[s].number + '-' + cases[k].id
  if (location.hash !== hash) history.replaceState(null, '', hash)
  render()
}
function restore() {
  const match = /^#s([1-3])-([a-z]+)$/.exec(location.hash)
  const i = match ? cases.findIndex((c) => c.id === match[2]) : -1
  if (i !== -1) {
    section = Number(match[1]) - 1
    selected = i
  }
  render()
}
window.addEventListener('hashchange', restore)
restore()

async function copy(text, target, success, fallback) {
  try {
    await navigator.clipboard.writeText(text)
    target.textContent = success
  } catch {
    fallback()
    target.textContent = t('已选中文字，请手动复制。', 'Text selected. Copy it manually.')
  }
}
byId('copy').onclick = () =>
  copy(
    byId('command').textContent,
    byId('copyStatus'),
    t('已复制安装命令。', 'Install command copied.'),
    () => window.getSelection().selectAllChildren(byId('command')),
  )
byId('share').onclick = () => {
  const url = new URL('./', location.href)
  if (english) url.searchParams.set('lang', 'en')
  url.hash = 's' + sections[section].number + '-' + cases[selected].id
  copy(url.href, byId('notice'), t('已复制当前对照的链接。', 'Link to this comparison copied.'), () => {
    const box = byId('manual')
    box.hidden = false
    box.value = url.href
    box.select()
  })
}
