// Read-only versions of the numeric Crisp Sketch blocks. Preserve malformed input as source.
function renderChart(name, source, box) {
  const fields = {
    'sketch-line': ['subtitle','prefix','unit','color','smooth'],
    'sketch-waffle': ['subtitle','cols','unit','percent'],
    'sketch-meter': ['max'],
    'sketch-radar': ['max','series']
  }
  if (!Object.hasOwn(fields, name)) return false
  const aliases = new Map(Object.entries({
    标题:'title', 副标题:'subtitle', sub:'subtitle', 前缀:'prefix', 单位:'unit', suffix:'unit',
    颜色:'color', 平滑:'smooth', 列数:'cols', columns:'cols', 百分比:'percent', 满分:'max', 系列:'series'
  }))
  const meta = {}, rows = []
  for (const line of source.split('\n').map(s => s.trim())) {
    if (!line || /^(#|\/\/)/.test(line)) continue
    const [label, val] = splitKeyValue(line) || []
    if (!label || !val) return false
    const key = aliases.get(label.toLowerCase()) || label.toLowerCase()
    if (key === 'title' || fields[name].includes(key)) {
      if (Object.hasOwn(meta, key)) return false
      meta[key] = val
    } else rows.push({label, val})
  }
  if (!rows.length || rows.length > 48) return false
  const number = s => /^[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/.test(s) ? Number(s.replace(/,/g,'')) : NaN
  const enabled = s => !/^(false|no|否|off|0)$/i.test(s)
  if ([meta.smooth,meta.percent].some(s => s && !/^(true|false|yes|no|是|否|on|off|0|1)$/i.test(s))) return false
  const wrap = document.createElement('div')
  wrap.className = 'cs-plot ' + name
  if ((meta.title || meta.subtitle) && !['sketch-waffle','sketch-radar'].includes(name)) {
    const head = wrap.createDiv({cls:'sketch-inkplot-head'})
    head.createSpan({cls:'sketch-inkplot-title',text:meta.title})
    if (meta.subtitle) head.createSpan({cls:'sketch-inkplot-sub',text:meta.subtitle})
  }

  if (name === 'sketch-line') {
    const color = normalizeColor(meta.color || 'mint')
    if (!color || rows.length < 2) return false
    wrap.style.setProperty('--plot-ink',color==='mint'?'var(--cs-inkplot-curve)':colorTokenToCss(color))
    for (const row of rows) {
      const [raw, ...notes] = row.val.split('*')
      const value = raw.trim()
      row.n = number(value.replace(/%$/,''))
      if (!Number.isFinite(row.n)) return false
      row.note = notes.join('*').trim()
      row.hi = notes.length > 0
      row.text = (meta.prefix || '') + value + (value.endsWith('%') ? '' : meta.unit || '')
    }
    if (rows.some(r=>r.text.endsWith('%')) && (rows.some(r=>!r.text.endsWith('%')) || (meta.unit && meta.unit !== '%'))) return false
    const lo = Math.min(...rows.map(r=>r.n)), hi = Math.max(...rows.map(r=>r.n))
    if (!Number.isFinite(hi-lo)) return false
    const plot = wrap.createDiv({cls:'dc-scroll'}).createDiv({cls:'dc-line'})
    const width = Math.max(40,...rows.map(r=>Math.max(estimateTextWidth(r.text,12),estimateTextWidth(r.label,14))+8))
    plot.style.minWidth = width * rows.length + 'px'
    const w=rows.length*80
    const svg = svgEl('svg',{viewBox:`0 0 ${w} 180`,preserveAspectRatio:'none','aria-hidden':'true'},plot)
    const defs=svgEl('defs',{},svg), uid=nextUid()
    addWobbleFilter(defs,'curve-'+uid,1.85,7)
    const wash=svgEl('linearGradient',{id:'wash-'+uid,x1:0,x2:0,y1:0,y2:1},defs)
    svgEl('stop',{offset:0,'stop-color':'var(--cs-inkplot-wash-top)','stop-opacity':.22},wash)
    svgEl('stop',{offset:1,'stop-color':'var(--cs-inkplot-wash-mid)','stop-opacity':0},wash)
    const ink=svgEl('g',{filter:'url(#curve-'+uid+')',fill:'none','stroke-linecap':'round'},svg)
    svgEl('path',{d:'M4 174V10m-4 6 4-6 4 6M4 174H'+(w-5)+'m-6-4 6 4-6 4',stroke:'var(--cs-inkplot-axis)','stroke-width':1.4},ink)
    const y = n => hi === lo ? 90 : 142 - 106 * ((n-lo)/(hi-lo))
    const lead = Math.max(26, Math.min(168,y(rows[0].n)+(y(rows[0].n)-y(rows[1].n))/4))
    const path = ['M4 '+lead]
    const annotated=rows.filter(r=>r.note).length
    if (lo < 0 && hi > 0) svgEl('line',{x2:w,y1:y(0),y2:y(0),stroke:'var(--cs-line-mid)','stroke-dasharray':'3 3'},svg)
    rows.forEach((r,i)=>{
      const mid = i*80, x = mid+40
      if (i && enabled(meta.smooth)) {
        const a=y(rows[i-1].n), b=y(r.n)
        // Clamp the sketch's smoothing handles so the curve cannot invent peaks.
        const clamp=v=>Math.max(Math.min(a,b),Math.min(Math.max(a,b),v))
        const c=clamp(a+(b-(i>1?y(rows[i-2].n):lead))/6)
        const d=clamp(b-((i+1<rows.length?y(rows[i+1].n):b)-a)/6)
        path.push(`C${mid-13} ${c} ${mid+13} ${d} ${x} ${b}`)
      } else path.push(`L${x} ${y(r.n)}`)
      const point = plot.createDiv({cls:'dc-point'+(r.hi?' dc-hi':'')})
      point.tabIndex=0
      point.style.setProperty('--y',y(r.n)/1.8+'%')
      if (r.hi) svgEl('ellipse',{cx:x,cy:y(r.n),rx:16,ry:12,transform:`rotate(-12 ${x} ${y(r.n)})`,stroke:'var(--cs-coral)','stroke-width':1.6},ink)
      point.createSpan({text:r.text})
      point.createDiv({text:r.label})
      if (r.note) {
        const left=x>w/2
        const room=left?rows.slice(0,i):rows.slice(i+1)
        const inline=annotated===1 && estimateTextWidth(r.note,12)<160 && room.every(p=>p.n<=r.n)
        if (inline) point.createSpan({cls:'dc-note '+(left?'to-left':'to-right'),text:r.note})
        wrap.createDiv({cls:'dc-note'+(inline?' dc-compact-note':''),text:r.label+' · '+r.note})
      }
    })
    const d=path.join(' ')
    svgEl('path',{d:d+' L'+(w-40)+' 174 L4 174 Z',fill:'url(#wash-'+uid+')'},ink)
    svgEl('path',{d,stroke:'var(--cs-inkplot-ghost)',transform:'translate(0 3)',opacity:.45},ink)
    svgEl('path',{d,stroke:'var(--plot-ink)','stroke-width':2.4,'vector-effect':'non-scaling-stroke'},ink)
  } else if (name === 'sketch-radar') {
    const max = number(meta.max || '100')
    if (rows.length < 3 || rows.length > 8 || !Number.isFinite(max) || max <= 0) return false
    for (const row of rows) {
      row.values = row.val.replace(/\*$/,'').trim().split(/\s*[,，/]\s*|\s+/).map(number)
      if (row.values.some(n=>!(n>=0 && n<=max))) return false
    }
    const count = rows[0].values.length
    const names = meta.series ? meta.series.split(/[,，|]/).map(s=>s.trim()) : ['当前','目标'].slice(0,count)
    if (count>2 || names.length!==count || names.includes('') || rows.some(r=>r.values.length!==count)) return false
    const group = wrap.createDiv({cls:'dc-matrix'})
    const svg = svgEl('svg',{viewBox:'-128 -104 256 208','aria-hidden':'true'},group)
    const uid=nextUid()
    addWobbleFilter(svgEl('defs',{},svg),uid,1.45,5)
    const web=svgEl('g',{filter:'url(#'+uid+')',stroke:'var(--cs-line-mid)',fill:'none'},svg)
    const point = (i,r) => [r*Math.sin(i*2*Math.PI/rows.length),-r*Math.cos(i*2*Math.PI/rows.length)]
    const shape = radius => rows.map((row,i)=>point(i,radius(row)).join(',')).join(' ')
    for (const radius of [23,46,70]) svgEl('polygon',{points:shape(()=>radius)},web)
    rows.forEach((r,i)=>{
      const [x2,y2]=point(i,70)
      svgEl('line',{x2,y2},web)
    })
    const legend = group.createDiv({cls:'dc-legend'})
    if (meta.title) legend.createDiv({cls:'sketch-inkplot-title',text:meta.title})
    const head = legend.createDiv({cls:'dc-series'})
    names.forEach((text,i)=>{
      const ink = colorTokenToCss(i?'blue':'mint')
      svgEl('polygon',{points:shape(r=>70*(r.values[i]/max)),stroke:i?ink:'var(--cs-inkplot-curve)','stroke-width':i?1.5:2.1,'stroke-dasharray':i?'4 3':'none',fill:ink,'fill-opacity':i ? .12 : .22},web)
      head.createSpan({text}).style.setProperty('--series-ink',ink)
    })
    const numbered = rows.some(r=>estimateTextWidth(r.label,11)>40)
    rows.forEach((r,i)=>{
      const [x,y] = point(i,85), [cx,cy] = point(i,70*(r.values[0]/max))
      const hi = r.val.endsWith('*')
      const dot=svgEl('circle',{cx,cy,r:4.5,fill:'var(--paper)',stroke:hi?'var(--cs-coral)':'var(--cs-inkplot-curve)','stroke-width':2},svg)
      svgEl('text',{x,y:y+4,'text-anchor':x>18?'start':x< -18?'end':'middle',fill:hi?'var(--cs-inkplot-callout-text)':'var(--ui)','font-size':11},svg).textContent=numbered?i+1:r.label
      const line = legend.createDiv({cls:'dc-key'+(hi?' dc-hi':''),text:(numbered?(i+1)+' ':'')+r.label})
      line.createEl('b',{text:r.values[0]+' / '+(r.values[1]??max)})
      line.onpointerenter=()=>dot.setAttribute('r',7.5)
      line.onpointerleave=()=>dot.setAttribute('r',4.5)
    })
  } else {
    const waffle = name === 'sketch-waffle'
    for (const [i,row] of rows.entries()) {
      const parts = row.val.split(/\s+/)
      const [raw,max] = parts[0].split('/')
      row.color = normalizeColor(parts[1],i,waffle)
      row.n = number(raw)
      if (parts.length>2 || !row.color || !Number.isFinite(row.n) || row.n<0) return false
      if (waffle) {
        if (max!==undefined) return false
      } else {
        const limit = number(max ?? meta.max ?? '10')
        if (parts[0].split('/').length>2 || !Number.isInteger(limit) || limit<3 || limit>20 || row.n>limit) return false
        const line = wrap.createDiv({cls:'dc-meter'})
        line.createSpan({text:row.label})
        const keys = line.createDiv({cls:'dc-keys'})
        keys.style.setProperty('--ink',keycapColor(row.color))
        for (let j=0;j<limit;j++) {
          const key = keys.createEl('i',{cls:j>=row.n?'is-off':''})
          key.style.setProperty('--lit',Math.min(1,Math.max(0,row.n-j))*100+'%')
        }
        line.createEl('b',{text:raw+'/'+limit}).style.color=colorTokenToCss(row.color)
      }
    }
    if (waffle) {
      const total = rows.reduce((s,r)=>s+r.n,0), cols = number(meta.cols || '10')
      if (!Number.isInteger(cols) || cols<2 || cols>25 || !Number.isFinite(total) || total<=0) return false
      if (meta.unit==='%' && Math.abs(total-100)>1e-8) return false
      const scaled = total>200 || rows.some(r=>!Number.isInteger(r.n))
      const tiles = scaled ? 100 : total
      const shares = rows.map(r=>scaled ? r.n/total*100 : r.n)
      const counts = shares.map(Math.floor)
      const order = shares.map((v,i)=>({i,frac:v-counts[i]})).sort((a,b)=>b.frac-a.frac)
      const remainder = tiles-counts.reduce((a,b)=>a+b,0)
      for (let i=0; i<remainder; i++) counts[order[i].i]++
      const group = wrap.createDiv({cls:'dc-matrix'})
      const grid = group.createDiv({cls:'dc-tiles',attr:{'aria-hidden':'true'}})
      grid.style.gridTemplateColumns = 'repeat('+cols+',1fr)'
      grid.style.maxWidth = Math.min(cols*24-5,cols*220/Math.ceil(tiles/cols))+'px'
      const legend = group.createDiv({cls:'dc-legend'})
      if (meta.title) legend.createDiv({cls:'sketch-inkplot-title',text:meta.title})
      if (meta.subtitle) legend.createDiv({cls:'sketch-inkplot-sub',text:meta.subtitle})
      rows.forEach((r,i)=>{
        const ink = keycapColor(r.color)
        const tiles=[]
        for(let j=0;j<counts[i];j++) {
          const tile=grid.createEl('i',{cls:r.color==='empty'?'is-off':'',attr:{title:r.label}})
          tile.style.background=ink
          tiles.push(tile)
        }
        const line = legend.createDiv({cls:'dc-share'})
        line.createEl('i').style.background=ink
        line.createSpan({text:r.label})
        const pct=enabled(meta.percent) && meta.unit!=='%'?' · '+Math.round(r.n/total*1000)/10+'%':''
        line.createEl('b',{text:r.n+' '+(meta.unit || '格')+pct})
        const light=active=>{
          grid.classList.toggle('is-dimmed',active)
          tiles.forEach(tile=>tile.classList.toggle('is-hi',active))
        }
        line.onpointerenter=()=>light(true)
        line.onpointerleave=()=>light(false)
      })
    }
  }
  box.append(wrap)
  return true
}

function keycapColor(color) {
  return isHexColor(color)?color:'var(--cs-waffle-'+(color==='empty'?'empty-bg':color)+')'
}
