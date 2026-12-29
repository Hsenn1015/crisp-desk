// A row or canvas can contain children with their own style declarations.
function componentStyle(source) {
  const style = Object.create(null), headers=[]
  if (!/@style/i.test(source)) return {style,body:source,headers}
  const lines = source.split('\n')
  for (let i=0; i<lines.length; i++) {
    if (/^\s*(?:===|\+\+\+|@item\b)/i.test(lines[i])) break
    const header=lines[i].match(/^\s*(?:%%\s*)?@style\s*[:：]\s*(.+)$/i)
    if (!header) continue
    for (const option of header[1].split(/[,;]/)) {
      const pair = option.match(/^\s*(\w+)\s*=\s*([^\s,;]+)\s*$/)
      if (pair) style[pair[1].toLowerCase()] = pair[2]
    }
    headers.push(i)
    lines[i]=null
  }
  return {style,body:lines.filter(line=>line!==null).join('\n'),headers}
}

// Widget renderers see the body without @style lines. Edits target the original source.
function componentLine(source,index) {
  for (const header of componentStyle(source).headers) if (header<=index) index++
  return index
}

function applyComponentStyle(box,style) {
  const w = +style.w>=160 && +style.w<=1600 ? Math.round(+style.w) : ({sm:460,md:620}[style.width])
  if (Number.isFinite(w) || style.width==='full') {
    box.classList.add('cs-styled-host','cs-st-has-w')
    box.style.setProperty('--cs-st-w',w?w+'px':'100%')
  }
  if (+style.h>=64 && +style.h<=2400) {
    box.classList.add('cs-st-has-h')
    box.style.setProperty('--cs-st-h',Number(style.h)+'px')
  }
  if (+style.scale>=.45 && +style.scale<=2) box.style.zoom = Number(style.scale)
  if (style.align==='center') box.classList.add('cs-st-center')
  if (['plain','cel','soft','frame'].includes(style.card)) box.classList.add('cs-st-card-'+style.card)
  if (['sharp','sm','lg'].includes(style.radius)) box.classList.add('cs-st-rad-'+style.radius)
  if (['compact','airy'].includes(style.pad)) box.classList.add('cs-st-pad-'+style.pad)
  for (const key of ['bg','text','border']) {
    if (!isHexColor(style[key])) continue
    box.classList.add('cs-st-has-'+key)
    box.style.setProperty('--cs-st-'+key,style[key])
  }
  if (isHexColor(style.accent)) {
    box.style.setProperty('--interactive-accent',style.accent)
    box.style.setProperty('--cs-accent-tint','color-mix(in srgb,var(--interactive-accent) 13%,var(--cs-card-bg))')
  }
  const width = /^[123]$/.test(style.borderwidth) ? +style.borderwidth : 0
  const line = style.borderstyle?.toLowerCase()
  const border = ['none','solid','dashed','dotted'].includes(line) ? line : width?'solid':null
  if (border) {
    box.classList.add('cs-st-border')
    box.style.setProperty('--cs-outer-border',border==='none'?'none':(width||1)+'px '+border+' var(--cs-st-border,var(--cs-line-mid))')
  }
}

function componentHint(name,source) {
  if (name==='sketch-loadcurve') return '检查 QPS 是否递增、P50 是否不高于 P99、错误率是否为 0–100。zones 需填范围内的单值或两个递增值'
  if (name==='sketch-boxplot') return isEngineeringChart(name,source)?
    '每组写成「名称 | 样本值, 样本值」，不能留空或带单位':'每组需 5 个递增或相等的统计值。原始样本请注明 mode: samples'
  if (name==='sketch-trace') return '检查调用层级和偏移，子调用的起止时间必须在父调用内'
  if (name==='sketch-postmortem') return '按时间升序提供四项指标，检查影响窗口和事件是否在采样范围内'
  if (name==='sketch-combo') return '每行需三项构成和一项增速，无基期用短横线表示'
  const fields=dataChartFields(name)
  return fields?'检查数值和列顺序（'+fields.join('、')+'）':'请核对组件名、字段和分隔符'
}

// Edits are keyed by original opening line, even when the replacement spans more lines.
function renderMessage(markdown, container, {edits,onBlock}={}) {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n')
  const output = edits && Object.keys(edits).length ? lines.slice() : null
  const inline = (node, text) => {
    const tokens = /`([^`\n]+)`|\*\*([^*\n]+)\*\*|\*([^*\n]+)\*|\[([^\[\]\n]+)\]\((https?:\/\/[^\s()]+)\)|==([^\s=](?:[^=\n]*[^\s=])?)==(?!=)/gi
    let pos = 0
    for (const m of text.matchAll(tokens)) {
      if (m[6] && text[m.index-1] === '=') continue
      node.append(text.slice(pos, m.index))
      const tag = m[1] ? 'code' : m[2] ? 'strong' : m[3] ? 'em' : m[4] ? 'a' : 'mark'
      const part = node.createEl(tag, {text: m[1] || m[2] || m[3] || m[4] || m[6]})
      if (tag === 'a') Object.assign(part, {href: m[5], target: '_blank', rel: 'noopener noreferrer'})
      pos = m.index + m[0].length
    }
    node.append(text.slice(pos))
  }
  const cells = line => line.trim().replace(/^\||\|$/g, '').split('|').map(s => s.trim())
  const tableStart = i => lines[i].includes('|') && lines[i+1]?.includes('|') &&
    cells(lines[i+1]).every(c => /^:?-+:?$/.test(c)) && cells(lines[i]).length === cells(lines[i+1]).length
  const list = /^\s*([-+*]|\d+[.)])\s+(.+)$/
  const fence = /^\s*(`{3,}|~{3,})(.*)$/
  const heading = /^\s*(#{1,6})\s+(.+)$/
  const rule = /^\s*(?:-{3,}|\*{3,})\s*$/
  for (let i = 0; i < lines.length;) {
    const line = lines[i]
    if (!line.trim()) { i++; continue }
    const start = line.match(fence)
    if (start) {
      const from = i++
      const end = new RegExp('^\\s*' + start[1][0] + '{' + start[1].length + ',}\\s*$')
      while (i < lines.length && !end.test(lines[i])) i++
      const original = lines.slice(from + 1, i).join('\n')
      const source = edits?.[from] ?? original
      const closed = i < lines.length
      if (closed) i++
      const name = start[2].trim()
      if (closed && renderWidget(name, source)) {
        if (output && source!==original) {
          output[from] += '\n'+source
          output.fill(null,from+1,i-1)
        }
        onBlock?.(container.lastElementChild,{from,name,source,original})
        continue
      }
      const raw=lines.slice(from,i).join('\n')
      if (name.startsWith('sketch-') || name==='mermaid') {
        const details=container.createEl('details',{cls:'cs-invalid'})
        const hint=closed?componentHint(name,componentStyle(source).body):'缺少结束围栏'
        details.createEl('summary',{text:'第 '+(from+1)+' 行 '+name+' 未显示 · '+hint+'（展开原文）'})
        details.createEl('pre').createEl('code',{text:raw})
      } else container.createEl('pre').createEl('code', {text:closed?source:raw})
    } else if (tableStart(i)) {
      const table = container.createDiv({cls: 'table-wrap'}).createEl('table')
      const head = table.createEl('thead').createEl('tr')
      for (const c of cells(line)) inline(head.createEl('th'), c)
      const body = table.createEl('tbody')
      i += 2
      while (i < lines.length && lines[i].includes('|') && !fence.test(lines[i])) {
        const row = body.createEl('tr')
        for (const c of cells(lines[i++])) inline(row.createEl('td'), c)
      }
    } else if (heading.test(line)) {
      const [, hashes, text] = lines[i++].match(heading)
      inline(container.createEl('h' + hashes.length), text)
    } else if (rule.test(line)) {
      container.createEl('hr')
      i++
    } else if (list.test(line)) {
      const ordered = /^\s*\d/.test(line)
      const group = container.createEl(ordered ? 'ol' : 'ul')
      if (ordered) group.start = parseInt(line, 10)
      while (i < lines.length && list.test(lines[i]) && /^\s*\d/.test(lines[i]) === ordered) {
        const item=group.createEl('li'), index=i, text=lines[i++].match(list)[2]
        const task=text.match(/^\[([ xX])\]\s+(.*)$/)
        if (!task) { inline(item,text); continue }
        item.className='desk-task'
        const label=item.createEl('label')
        const input=label.createEl('input',{attr:{type:'checkbox'}})
        input.checked=task[1]!==' '
        // Only sketch-text has an editable source block for Markdown export.
        input.disabled=container.dataset.kind!=='sketch-text'
        inline(label.createSpan(),task[2])
        input.onclick=e=>{
          if (!container.commitLine) return
          e.preventDefault()
          container.commitLine(index,line=>line.replace(/\[([ xX])\]/,(_,v)=>v===' '?'[x]':'[ ]'))
        }
      }
    } else if (line.startsWith('>')) {
      const quote=container.createEl('blockquote')
      while (lines[i]?.startsWith('>')) {
        if (quote.hasChildNodes()) quote.createEl('br')
        inline(quote,lines[i++].replace(/^>\s?/, ''))
      }
    } else {
      const p = container.createEl('p')
      inline(p, lines[i++])
      while (i < lines.length && lines[i].trim() && ![fence, heading, list, rule, /^>/].some(re => re.test(lines[i])) && !tableStart(i)) {
        p.createEl('br')
        inline(p, lines[i++])
      }
    }
  }

  groupDayTimelines(container)
  if (container.id==='read') groupChartPairs(container)
  if (container.matches('article.markdown-rendered')) reportSections(container)
  return output ? output.filter(s=>s!==null).join('\n') : markdown

  // Same column and stacking delimiters as Obsidian's sketch-row. Do not
  // accept nested rows or nested fences. Keep malformed rows in the source view.
  function columns(source, box) {
    let count = 2, column, part
    const parts = []
    for (const [index,line] of source.split('\n').entries()) {
      const marker = line.trim().match(/^(===|\+\+\+)\s*(sketch-[a-z-]+)$/)
      if (marker) {
        if (marker[2] === 'sketch-row') return false
        if (marker[1] === '===') column = box.createDiv({cls:'desk-column'})
        if (!column) return false
        part = {name:marker[2], lines:[], column, start:index+1}
        parts.push(part)
      } else if (/^\s*(?:===|\+\+\+)/.test(line) || fence.test(line)) return false
      else if (part) part.lines.push(line)
      else if (line.trim()) {
        const match = line.trim().match(/^(?:cols|列数)\s*[:：]\s*([234])$/)
        if (!match) return false
        count = Number(match[1])
      }
    }
    if (box.childElementCount < 2) return false
    box.classList.add('desk-columns')
    box.style.setProperty('--desk-count', Math.min(count,box.childElementCount))
    return parts.every(p=>child(box,p.name,p.lines,p.column,p.start))
  }

  function child(parent,name,lines,target,start) {
    const raw=lines.join('\n').trim()
    if (!renderWidget(name,raw,target)) return false
    if (onBlock) {
      const first=start+lines.findIndex(s=>s.trim())
      target.lastElementChild.commitLine=(index,change)=>parent.commitLine(first+componentLine(raw,index),change)
    }
    return true
  }

  function renderWidget(name, raw, target=container) {
    const {body:source,style} = componentStyle(raw)
    if (!source.trim()) return false
    const box = document.createElement('div')
    box.className = 'widget'
    box.dataset.kind = name
    if (name === 'sketch-draft') {
      if (target!==container) return false
      if (typeof renderDraft==='function') renderDraft(box,source,!!onBlock)
      else box.createDiv({cls:'cs-live-static',text:'组件草稿 · 请在 Crisp Desk 聊天中预览和收藏'})
    } else if (/^sketch-x-[a-z][a-z0-9-]{0,39}$/.test(name)) {
      if (target!==container) return false
      if (typeof renderAddon==='function') renderAddon(box,name.slice(9),source,!!onBlock)
      else box.createDiv({cls:'cs-live-static',text:name+'\n'+source})
    } else if (name === 'sketch-live') {
      if (target!==container) return false
      if (typeof renderLive==='function' && onBlock) renderLive(box,source)
      else box.createDiv({cls:'cs-live-static',text:'Live 交互内容 · 请在 Crisp Desk 聊天中点击运行'})
    } else if (name === 'sketch-text') {
      if (source.split('\n').some(line=>fence.test(line))) return false
      renderMessage(source,box)
    } else if (name === 'sketch-row') {
      if (!columns(source,box)) return false
    } else if (name === 'mermaid') {
      if (!renderDiagram(source,box)) return false
    } else if (name === 'sketch-canvas') {
      if (!renderCanvas(source,box,(lang,lines,parent,start)=>child(box,lang,lines,parent,start))) return false
    } else if (!renderCard(name,source,box)) return false
    if (!box.childElementCount || box.querySelector('.cs-chart-error')) return false
    applyComponentStyle(box,style)
    target.append(box)
    return true
  }

  function renderCard(name,source,box) {
    const rows = source.split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('#'))
    if (!rows.length) return false
    if (name === 'sketch-bar') {
      // The plugin clamps negative numbers to zero and skips malformed rows.
      for (const row of rows) {
        if (row.startsWith('//')) continue
        const [key, val] = splitKeyValue(row) || []
        if (!key) return false
        if (/^(title|标题|subtitle|sub|副标题|prefix|前缀|unit|suffix|单位)$/i.test(key)) continue
        const [value, color, extra] = val.split('*')[0].trim().split(/\s+/)
        if (!/^\+?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?%?$/.test(value) ||
            !Number.isFinite(parseNumericValue(value)) || extra || (color && !normalizeColor(color))) return false
      }
      renderSketchBar(source, box)
    } else if (name === 'sketch-timeline') {
      for (const row of rows) {
        const parts = row.replace(/^[-*+]\s+/, '').split('|').map(s => s.trim())
        if (parts.length < 2 || !parts[0] || !parts[1]) return false
        if (parts.length > 2) {
          const [icon, color, extra] = parts[0].split(/\s+/)
          if (!Object.hasOwn(TIMELINE_ICON_MAP, icon.toLowerCase()) || extra || (color && !normalizeColor(color))) return false
        }
      }
      renderTimeline(source, box)
    } else return renderTravel(name,source,box) || renderChart(name,source,box) || renderDataChart(name,source,box) || renderBlock(name,source,box) ||
      renderPortableCard(name,source,box) || renderPlot(name,source,box)
    return true
  }
}

// Add navigation to structured reports without wrapping editable blocks or changing Markdown.
function reportSections(root) {
  root.classList.remove('cs-report')
  const titles=root.querySelectorAll(':scope > h1')
  const sections=root.querySelectorAll(':scope > h2, :scope > .chart-pair > h2')
  if (titles.length!==1 || titles[0]!==root.querySelector(':scope > :not(.author)') || sections.length<3 ||
      !root.querySelector('.cs-data-chart, .cs-table-card, .cs-metrics')) return
  root.classList.add('cs-report')
  const intro=titles[0].nextElementSibling
  // Keep short label/value pairs together. Leave prose and ordinary quotes alone.
  if (intro?.matches('blockquote')) {
    intro.normalize()
    const labels=intro.querySelectorAll(':scope > strong')
    if (labels.length>1 && intro.firstChild===labels[0] &&
        [...labels].every(el=>el.textContent.length<=6 && /^[\s：:]/.test(el.nextSibling?.textContent)) &&
        [...intro.querySelectorAll('br')].every(br=>br.nextSibling?.matches?.('strong'))) {
      intro.classList.add('cs-meta')
      for (const label of labels) {
        const field=document.createElement('span')
        label.before(field)
        field.append(label)
        while (field.nextSibling && !field.nextSibling.matches?.('br,strong')) field.append(field.nextSibling)
      }
    }
  }
  const nav=root.createDiv({cls:'cs-jump',attr:{role:'navigation','aria-label':'报告章节'}})
  const menu=sections.length>8 ? nav.createEl('details') : nav
  if (menu===nav) nav.createSpan({text:'快速跳转'})
  else menu.createEl('summary',{text:'快速跳转 · '+sections.length+' 个章节'})
  for (const section of sections) {
    const title=section.textContent.trim()
    const label=title.replace(/^(?:[一二三四五六七八九十]+、|\d+[、.]\s+)\s*/,'') || title
    const button=menu.createEl('button',{text:label,attr:{type:'button',title}})
    button.onclick=()=>{
      if (menu!==nav) menu.open=false
      section.tabIndex=-1
      section.focus({preventScroll:true})
      section.scrollIntoView({block:'start'})
    }
  }
  const anchor=intro?.matches('blockquote') ? intro : titles[0]
  anchor.after(nav)
}

// Move the existing nodes so both charts keep their own edits and source lines.
function groupChartPairs(container) {
  const chart=node=>['sketch-bar','sketch-line','sketch-waffle'].includes(node?.dataset.kind) || (!!dataChartFields(node?.dataset.kind) && !node.querySelector('.cs-engineering'))
  for (const title of container.querySelectorAll(':scope > :is(h2,h3,h4)')) {
    const left=title.nextElementSibling, next=left?.nextElementSibling, right=next?.nextElementSibling
    if (next?.tagName!==title.tagName || !chart(left)) continue
    const shortPlan=right?.dataset.kind==='sketch-timeline' && right.querySelectorAll('.sketch-step').length<=4
    if (!chart(right) && !shortPlan) continue
    const pair=document.createElement('section')
    pair.className='chart-pair'
    title.before(pair)
    pair.append(title,left,next,right)
  }
}

// Only adjacent date + timeline pairs share a switch. Keep the original headings for print.
function groupDayTimelines(container) {
  const date = /^(第\s*[一二三四五六七八九十百零两\d]+\s*[天日]|D(?:ay)?\s*\d+|(?:周|星期)[一二三四五六日天]|(?:\d{4}年)?\d{1,2}月\d{1,2}[日号]|(?:\d{4}[-/])?\d{1,2}[-/]\d{1,2})(?=$|[\s·｜|：:（(—-])/i
  for (let node=container.firstElementChild; node;) {
    const days=[]
    const level=node.tagName
    while (node && /^H[2-4]$/.test(level) && node.tagName===level && node.nextElementSibling?.dataset.kind==='sketch-timeline') {
      const title=node.textContent.trim()
      const label=title.match(date)?.[1]
      if (!label || node.querySelector('a')) break
      const chart=node.nextElementSibling
      days.push({heading:node,chart,label,title})
      node=chart.nextElementSibling
    }
    if (!days.length) node=node.nextElementSibling
    if (days.length<2) continue
    const group=document.createElement('section')
    group.className='day-view'
    days[0].heading.before(group)
    const head=group.createDiv({cls:'day-head'})
    const controls=head.createDiv({cls:'day-switch',attr:{role:'group','aria-label':'切换日期'}})
    const detail=head.createSpan({cls:'day-detail'})
    function select(index) {
      days.forEach(({button,panel},i)=>{
        button.setAttribute('aria-pressed',i===index)
        panel.classList.toggle('is-current',i===index)
      })
      const day=days[index]
      detail.textContent=day.title.slice(day.label.length).replace(/^[\s·｜|：:—-]+/,'')
    }
    days.forEach((day,i)=>{
      const id=nextUid()
      day.panel=group.createDiv({cls:'day-panel',attr:{id,role:'region','aria-label':day.title}})
      day.panel.append(day.heading,day.chart)
      day.button=controls.createEl('button',{text:day.label,attr:{'aria-controls':id,title:day.title}})
      day.button.onclick=()=>select(i)
    })
    select(0)
  }
}
