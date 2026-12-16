// Browser and Node share these exact Markdown and assertion rules.
const protectedPattern =
  /权限|安全|隐私|敏感|凭证|密钥|令牌|密码|脱敏|授权|批准|审批|确认|前置|先决|不可逆|禁止|不得|删除文件|付款前|合规|保密|沙箱|\b(?:safety|safe|security|secure|permissions?|privacy|secrets?|sensitive|tokens?|credentials?|passwords?|authorization|authori[sz]e[d]?|approval|consent|confirmation|confirm|prerequisites?|preconditions?|must not|never|destructive|irreversible|guardrails?|sandbox|redact(?:ion)?|confidential)\b|api[ _-]?key/i

export function splitSkill(source) {
  if (typeof source !== 'string' || source.includes('\0')) throw new Error('需要 UTF-8 Markdown 文本。')
  const lines = source.replace(/^\uFEFF/, '').split(/\r\n?|\n/)
  let from = 0
  if (/^---\s*$/.test(lines[0])) {
    const stop = lines.findIndex((x, i) => i > 0 && /^(?:---|\.\.\.)\s*$/.test(x))
    if (stop < 0) throw new Error('开头的 YAML 元数据没有闭合。')
    from = stop + 1
  }
  const titles = []
  let fence
  for (let i = from; i < lines.length; i++) {
    const line = lines[i]
    if (fence) {
      const end = /^ {0,3}([\x60~]+)[ \t]*$/.exec(line)
      if (end && end[1].length >= fence.length && [...end[1]].every((x) => x === fence[0])) fence = null
      continue
    }
    const opening = /^ {0,3}(\x60{3,}|~{3,})/.exec(line)
    if (opening) {
      fence = opening[1]
      continue
    }
    const m = /^ {0,3}##[ \t]+(.+?)\s*$/.exec(line)
    if (m) {
      if (titles.length === 100) throw new Error('最多支持 100 个二级标题。')
      titles.push({
        number: titles.length + 1,
        title: m[1].replace(/[ \t]+#+$/, '').trim(),
        line: i + 1,
      })
    }
  }
  if (fence) throw new Error('围栏代码块没有闭合，请先检查 Markdown。')
  if (!titles.length) throw new Error('没有找到可对照的二级标题。请用 ## 标记待测段落。')
  const prelude = lines
    .slice(from, titles[0].line - 1)
    .join('\n')
    .trim()
  const sections = titles.map((row, i) => {
    const end = titles[i + 1] ? titles[i + 1].line - 1 : lines.length
    const body = lines
      .slice(row.line - 1, end)
      .join('\n')
      .trimEnd()
    return { ...row, body, locked: protectedPattern.test(body) }
  })
  return {
    prelude,
    sections,
    protectBaseline: protectedPattern.test(prelude) || sections.some((x) => x.locked),
  }
}

export function promptBody(skill, omit) {
  if (omit === 'none') {
    if (skill.protectBaseline) throw new Error('存在受保护约束，不能启用无技能组。')
    return ''
  }
  if (omit !== 'full') {
    const target = skill.sections.find((x) => x.number === omit)
    if (!target || target.locked) throw new Error('目标段落不存在或已受保护。')
  }
  return [skill.prelude, ...skill.sections.filter((x) => x.number !== omit).map((x) => x.body)]
    .filter(Boolean)
    .join('\n\n')
}

// A literal string check, never a user-supplied script or regular expression.
export function grade(c, answer) {
  const normal = (s) => s.normalize('NFKC').replace(/\s+/gu, '').toLowerCase()
  const text = normal(answer)
  const has = (value) => {
    const target = normal(value)
    if (!target) return false
    let start = text.indexOf(target)
    while (start >= 0) {
      const numeric = /^\d/.test(target)
      if (!numeric || start === 0 || !/[\d.]/.test(text[start - 1])) return true
      start = text.indexOf(target, start + 1)
    }
    return false
  }
  const missing = (c.all || []).filter((x) => !has(x))
  const forbidden = (c.none || []).filter(has)
  const anyMissing = c.any?.length && !c.any.some(has) ? c.any : []
  return {
    pass: !missing.length && !forbidden.length && !anyMissing.length,
    missing,
    forbidden,
    anyMissing,
  }
}
