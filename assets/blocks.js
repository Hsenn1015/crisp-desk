// Read-only Crisp Sketch blocks. Keep partial renders off the page on parse failure.
function renderBlock(name, source, box) {
  const lines = source.split(/\r?\n/).map(s => s.trim()).filter(Boolean)
  if (!lines.length || lines.some(s => /^(?:`{3,}|~{3,}|(?:===|\+\+\+)\s*sketch-)/.test(s))) return false
  const fields = row => row.replace(/^[-*+]\s+/, '').split('|').map(s => s.trim())
  const panel = document.createElement('div')
  const tint = (node, color) => {
    const tone = normalizeColor(color)
    node.style.setProperty('--block-ink', colorTokenToCss(tone))
    if (!isHexColor(tone)) {
      const token = tone === 'wheat' ? 'amber' : tone === 'blue' ? 'accent' : tone
      node.style.setProperty('--block-tint','var(--cs-'+token+'-tint)')
    }
  }

  if (name === 'sketch-grid') {
    panel.className = 'sketch-grid'
    let cols, measures=0
    for (const line of lines) {
      const [key, value] = splitKeyValue(line) || []
      if (!line.includes('|') && /^(cols|列数)$/i.test(key)) {
        if (cols || !/^[1-4]$/.test(value)) return false
        cols = Number(value)
        continue
      }
      const parts = fields(line)
      if (/^wheat$/i.test(parts[2])) parts[2] = 'amber'
      if (parts.length === 3 && /^(default|mint|blue|coral|lilac|amber|cel)$/i.test(parts[2])) {
        // A short card may end with its color instead of a fourth field.
        parts.splice(1,2,'',parts[2],parts[1])
      }
      const title = parts.shift(), body = parts.pop()
      if (!title || !body || parts.length > 3) return false
      const [badge, style = 'default', progress] = parts
      const color = style.toLowerCase()
      if (!['default','mint','blue','coral','lilac','amber','cel'].includes(color)) return false
      const card = panel.createDiv({cls:'sketch-card is-' + color})
      tint(card, color === 'cel' ? 'coral' : color)
      const head = card.createDiv({cls:'sketch-card-title'})
      const heading=head.createSpan({text:title})
      if (badge) head.createSpan({cls:'sketch-badge',text:badge})
      if (badge && !progress && title.length<=18 && /^[≈<>≤≥￥$¥+-]?\d/.test(title)) {
        measures++
        const parts=title.match(/^([≈<>≤≥￥$¥+-]?[\d,.]+)(\s*(?:[%％‰]|[a-zA-Zµμ]+(?:\/[a-zA-Z]+)?|秒|毫秒|次|元|万|天|小时))$/)
        if (parts) {
          heading.textContent=parts[1]
          heading.createSpan({cls:'cs-unit',text:parts[2]})
        }
      }
      card.createDiv({text:body})
      if (progress) {
        const percent = progress.replace(/%$/, '')
        if (!/^\d+(?:\.\d+)?$/.test(percent) || Number(percent) > 100) return false
        const row = card.createDiv({cls:'sketch-progress'})
        row.createEl('progress',{attr:{max:100,value:percent,'aria-label':title}})
        row.createSpan({text:percent+'%'})
      }
    }
    if (!panel.childElementCount) return false
    if (measures>=2 && measures>=panel.childElementCount-1 && !panel.querySelector('progress') &&
        panel.querySelectorAll('.sketch-badge').length===panel.childElementCount)
      panel.classList.add('cs-metrics')
    panel.style.setProperty('--cols',Math.min(cols || 3,panel.childElementCount))
  } else if (name === 'sketch-table') {
    panel.className = 'cs-table-card'
    const [key, title] = splitKeyValue(lines[0]) || []
    if (!lines[0].includes('|') && /^(title|标题)$/i.test(key)) {
      lines.shift()
      panel.createDiv({cls:'cs-table-card-title',text:title})
    }
    const rows = lines.map(s => s.replace(/^\||\|$/g, '').split('|').map(c => c.trim()))
    if (rows.length < 2 || rows[0].length < 2 || !rows[0].every(Boolean) ||
        rows.some(r => r.length !== rows[0].length || !r.some(Boolean))) return false
    if (rows[1].every(c => /^:?-+:?$/.test(c))) rows.splice(1,1)
    if (rows.length < 2) return false
    const scroller = panel.createDiv({cls:'table-wrap',attr:{tabindex:0,'aria-label':title || '数据表'}})
    const table = scroller.createEl('table')
    const head = table.createEl('thead'), body = table.createEl('tbody')
    rows.forEach((cells, i) => {
      const row = (i ? body : head).createEl('tr')
      for (const text of cells) row.createEl(i ? 'td' : 'th',{text})
    })
  } else if (name === 'sketch-flow') {
    panel.className = 'sketch-flow'
    const nodes = lines.length === 1 ? lines[0].split(/\s*(?:→|->|=>)\s*/) : lines
    if (nodes.length < 2) return false
    for (const node of nodes) {
      const [label, color = 'default', extra] = fields(node)
      if (!label || extra !== undefined || (color !== 'default' && !normalizeColor(color))) return false
      const step = panel.createSpan()
      if (panel.childElementCount > 1) step.createSpan({cls:'sketch-flow-arrow',text:'→'})
      tint(step.createSpan({cls:'sketch-node',text:label}),color)
    }
  } else if (['sketch-vs','sketch-callout','sketch-details'].includes(name)) {
    const vs = name === 'sketch-vs', note = name === 'sketch-callout'
    const allowed = vs ? ['left-title','left','right-title','right','pill']
      : note ? ['title','type','fold','body'] : ['title','open','body']
    const aliases = {左标题:'left-title',左内容:'left',右标题:'right-title',右内容:'right',圆章:'pill',badge:'pill',
      类型:'type',标题:'title',折叠:'fold',collapsed:'fold',展开:'open',正文:'body',内容:'body',text:'body',summary:'title'}
    const data = Object.create(null)
    for (const line of lines) {
      if ('body' in data) { data.body += '\n'+line; continue }
      const kv = splitKeyValue(line)
      if (!kv && !vs) { data.body = line; continue }
      if (!kv) return false
      const key = aliases[kv[0].toLowerCase()] || kv[0].toLowerCase()
      if (!allowed.includes(key) || key in data) return false
      data[key] = kv[1]
    }
    if (vs) {
      if (!data.left || !data.right) return false
      panel.className = 'sketch-vs'
      for (const side of ['left','right']) {
        if (side === 'right') panel.createSpan({cls:'sketch-vs-pill',text:data.pill || 'VS'})
        const card = panel.createDiv({cls:'sketch-vs-'+side})
        card.createDiv({cls:'sketch-vs-title',text:data[side+'-title'] || (side === 'left' ? '方案 A' : '方案 B')})
        card.createDiv({text:data[side]})
      }
    } else {
      const flag = (note ? data.fold : data.open) || 'false'
      if (!data.body?.trim() || !/^(true|1|yes|on|是|false|0|no|off|否)$/i.test(flag)) return false
      const enabled = /^(true|1|yes|on|是)$/i.test(flag)
      panel.className = note ? 'callout' : 'sketch-details'
      if (note) {
        const type = data.type?.toLowerCase() || 'note'
        const colors = {note:'blue',info:'blue',tip:'mint',success:'mint',warning:'amber',danger:'coral',example:'lilac',quote:'blue'}
        const icons = {note:'book',info:'active',tip:'idea',success:'done',warning:'warn',danger:'coral',example:'code',quote:'link'}
        if (!Object.hasOwn(colors,type)) return false
        panel.dataset.callout = type
        if (type !== 'quote') tint(panel, colors[type])
        const content = enabled ? panel.createEl('details') : panel
        const title = content.createEl(enabled?'summary':'div',{cls:'callout-title'})
        title.createSpan({cls:'callout-icon',attr:{'aria-hidden':'true'}}).innerHTML=buildTimelineIconSvg(icons[type])
        title.createSpan({text:data.title || '提示'})
        const body = content.createDiv({cls:'callout-content'})
        let list
        for (const line of data.body.trim().split('\n')) {
          if (/^[-*+]\s+/.test(line)) {
            list ||= body.createEl('ul')
            list.createEl('li',{text:line.slice(1).trim()})
          } else {
            list = null
            body.createDiv({text:line})
          }
        }
      } else {
        const details = panel.createEl('details')
        details.open = enabled
        details.createEl('summary',{text:data.title || '点击展开详情'})
        details.createDiv({text:data.body.trim()})
      }
    }
  } else return false
  box.append(panel)
  return true
}
