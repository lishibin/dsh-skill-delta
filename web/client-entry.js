// The DSH browser loader runs this module in the user's Web UI.
// The report iframe has an opaque origin and receives only the bundled example.
window.__ModuleLoader__.load({
  id: 'dsh-skill-delta',
  factory(require) {
    const { createElement: h } = require('react')
    const report = '__SKILL_DELTA_OFFLINE_PAGE__'
    function Panel() {
      return h('iframe', {
        title: 'Skill Delta',
        sandbox: 'allow-scripts allow-downloads allow-popups allow-popups-to-escape-sandbox',
        srcDoc: report,
        style: { display: 'block', width: '100%', height: '100%', border: 0, minHeight: 0 },
      })
    }
    function Icon({ size = 20 }) {
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.7,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': true,
        },
        h('path', { d: 'M12 3 22 21H2ZM9 16h6' }),
      )
    }
    function put(parent, tag, text, css) {
      const item = document.createElement(tag)
      if (text !== null) item.textContent = text
      item.style.cssText = css
      parent.appendChild(item)
      return item
    }
    // Some DSH versions keep the welcome screen over command-only sessions.
    // A local acknowledgement is visible even before the first model turn.
    function showResult(result) {
      const dialog = document.createElement('dialog')
      dialog.id = 'dsh-skill-delta-result'
      dialog.setAttribute('aria-labelledby', 'dsh-skill-delta-heading')
      dialog.style.cssText =
        'width:min(650px,calc(100vw - 32px));box-sizing:border-box;padding:0;max-height:85dvh;overflow:auto;position:fixed;inset:0;margin:auto;border:1px solid #cddad9;border-radius:16px;background:#fff;color:#182c36;box-shadow:0 20px 72px #0d333541;font:15px/1.65 system-ui,sans-serif;'
      const head = put(
        dialog,
        'div',
        null,
        'display:flex;align-items:center;gap:12px;padding:20px 24px 16px;border-bottom:1px solid #e2e8eb',
      )
      put(
        head,
        'span',
        'Δ',
        'display:grid;place-items:center;width:32px;height:32px;border-radius:8px;background:#006d5c;color:white;font:700 22px system-ui',
      )
      const heading = put(head, 'h2', 'Skill Delta', 'font:650 19px system-ui;color:#172b34;margin:0')
      heading.id = 'dsh-skill-delta-heading'
      const text = String(result.text || '')
      const error = result.kind === 'error'
      const example = text.startsWith('离线回放')
      const confirmation =
        !error &&
        text.startsWith('Skill Delta  ·  实验计划 ') &&
        text.match(/\/skill-delta run [a-f0-9]{12}$/)
      const label = error ? '未完成' : example ? '离线回放' : confirmation ? '实验计划' : '对照结果'
      put(
        head,
        'span',
        label,
        'margin-left:auto;background:' +
          (error ? '#ffede7;color:#a33821' : '#e5f5ee;color:#006250') +
          ';padding:2px 9px;border-radius:6px;font-size:13px;font-weight:600',
      )
      const article = put(dialog, 'div', null, 'padding:20px 24px;overflow-wrap:anywhere')
      // Never interpret model output, file names, or user text as HTML.
      put(
        article,
        'div',
        text,
        'white-space:pre-wrap;font:15px/1.85 system-ui,sans-serif;text-align:left;user-select:text;color:#182c36',
      )
      const foot = put(
        dialog,
        'div',
        null,
        'padding:14px 24px 18px;display:flex;align-items:center;justify-content:flex-end;gap:10px;flex-wrap:wrap;border-top:1px solid #e2e8eb',
      )
      const button =
        'font:550 14px/1.5 system-ui;cursor:pointer;border-radius:7px;padding:8px 15px;border:1px solid #b8c9ce;'
      if (navigator.clipboard?.writeText) {
        const action = confirmation ? '复制确认命令' : '复制结果'
        const copy = put(foot, 'button', action, button + 'background:white;color:#1e3940')
        copy.type = 'button'
        copy.onclick = async () => {
          try {
            await navigator.clipboard.writeText(confirmation ? confirmation[0] : text)
            copy.textContent = '已复制'
          } catch {
            copy.textContent = '请手动复制'
          }
        }
      }
      const done = put(
        foot,
        'button',
        '关闭',
        button + 'background:#006d5c;border-color:#006d5c;color:white',
      )
      done.type = 'button'
      done.autofocus = true
      done.onclick = () => dialog.close()
      dialog.addEventListener('close', () => dialog.remove(), { once: true })
      document.body.appendChild(dialog)
      try {
        dialog.showModal()
      } catch {
        dialog.remove()
        return null
      }
      return dialog
    }
    return {
      inject: ['slots'],
      apply(ctx) {
        let dialog
        const clear = () => {
          if (dialog?.open) dialog.close()
          dialog?.remove()
          dialog = null
        }
        ctx.effect(() => clear, 'Skill Delta result window')
        ctx.on('command/executed', (_session, command, result) => {
          if (command !== 'skill-delta' && command !== '/skill-delta') return
          clear()
          if (result?.text) dialog = showResult(result)
        })
        const id = 'dsh-skill-delta'
        function mount(slot, options, render) {
          ctx.effect(
            () => ctx.slots.inject(slot, () => ctx.slots.register({ name: slot, ...options }, render)),
            'Skill Delta ' + slot,
          )
        }
        mount('main', { key: id }, Panel)
        mount('sidebar.panellist', { id, label: () => 'Skill Delta', order: 42 }, Icon)
      },
    }
  },
})
