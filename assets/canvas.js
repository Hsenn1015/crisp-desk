// Read-only sketch-canvas. A bad directive or child leaves the whole fence intact.
function renderCanvas(source, box, renderChild) {
  const parts = []
  let height = 460, bg = 'dots', border = true, item
  for (const [index,raw] of source.split(/\r?\n/).entries()) {
    const line = raw.trim()
    const match = /^@(item|zone|label|arrow|stroke|shape)(?:\s|$)/i.exec(line)
    if (match) {
      if (parts.length >= 256) return false
      const type = match[1].toLowerCase(), attrs = Object.create(null)
      const field = /\s+([\w-]+)=(?:"([^"]*)"|'([^']*)'|([^\s"']+))/y
      let pos = type.length + 1
      while (pos < line.length) {
        field.lastIndex = pos
        const m = field.exec(line)
        if (!m || m[1].toLowerCase() in attrs) return false
        attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4]
        pos = field.lastIndex
      }
      item = type === 'item' ? [] : null
      parts.push({type, attrs, item, startLine:index+1})
    } else if (item) item.push(raw)
    else if (line) {
      const [key, value] = splitKeyValue(line) || []
      if (/^(height|高度)$/i.test(key) && +value >= 220 && +value <= 2400) height = +value
      else if (/^(bg|背景)$/i.test(key) && /^(dots|grid|plain)$/i.test(value)) bg = value.toLowerCase()
      else if (/^(border|边框)$/i.test(key)) border = !/^(false|off|none|隐藏|无)$/i.test(value)
      else return false
    }
  }
  if (!parts.length) return false

  const root = document.createElement('div')
  root.className = 'cs-canvas-root' + (border ? '' : ' is-borderless')
  const tools = root.createDiv({cls:'cv-tools',attr:{role:'group','aria-label':'画板缩放'}})
  const view = root.createDiv({cls:'cv-view is-bg-'+bg,attr:{role:'region','aria-label':'自由画板，可滚动查看',tabindex:0}})
  const paper = view.createDiv({cls:'cv-paper'})
  const stage = paper.createDiv({cls:'cs-canvas-stage'})
  const ink = svgEl('svg',{class:'cs-canvas-draw-svg','aria-hidden':true},stage)
  const nodes = new Map(), arrows = [], count = {zone:0,item:0,label:0}
  let width = 220, points = 0
  function include(x, y) {
    width = Math.max(width,x+18)
    height = Math.max(height,y+18)
  }
  function path(d, color, weight, head) {
    const id = nextUid()
    if (head) {
      const marker = svgEl('marker',{id,orient:'auto',refX:10,refY:6,markerWidth:12,markerHeight:12,markerUnits:'userSpaceOnUse'},ink)
      svgEl('path',{d:'M2 2 L10 6 L2 10',stroke:color,'stroke-width':2},marker)
    }
    return svgEl('path',{d,stroke:color,'stroke-width':weight,'marker-end':head ? 'url(#'+id+')' : null},ink)
  }
  const icons = {spark:'✦',idea:'💡',check:'✓',alert:'⚠',ask:'?',flag:'⚑',bookmark:'🔖',heart:'♡',rocket:'🚀',pin:'📌',search:'🔍'}
  for (const {type,attrs:a,item,startLine} of parts) {
    const token = normalizeColor(a.color,type === 'zone' ? 0 : 2)
    if (!token) return false
    const color = colorTokenToCss(token)
    const start = {item:24,zone:20,label:40}[type] || 0
    const x = +(a.x ?? start), y = +(a.y ?? start)
    if (![x,y].every(v=>v>=0 && v<=4096) || a.text?.length>512 || a.num?.length>24) return false
    if (type === 'arrow') {
      const label = a.text && stage.createDiv({cls:'cs-cv-arrow-pill',text:a.text})
      if (label) label.style.setProperty('--cv-ink',color)
      arrows.push({from:a.from,to:a.to,label,line:path('',color,2,true)})
    } else if (type === 'stroke') {
      const pts = (a.pts || '').trim().split(/\s+/)
      if (pts.length < 2 || (points+=pts.length)>8192) return false
      const coords = pts.map(pair=>pair.split(',').map(Number))
      for (const p of coords) {
        if (p.length !== 2 || !p.every(v=>v>=0 && v<=4096)) return false
        include(...p)
      }
      const marker = a.tool === 'marker', weight = +(a.width ?? (marker ? 14 : 2.6))
      if (!(weight>0 && weight<=24)) return false
      path('M'+coords.join(' '),color,weight).setAttribute('opacity',marker ? .32 : 1)
    } else if (type === 'shape') {
      const w = +(a.w ?? 80), h = +(a.h ?? 50), weight = +(a.width ?? 2.4)
      if (!(weight>0 && weight<=8 && x+w>=0 && x+w<=4096 && y+h>=0 && y+h<=4096)) return false
      include(Math.max(x,x+w),Math.max(y,y+h))
      const style = {stroke:color,'stroke-width':weight,fill:color,'fill-opacity':.06}
      if (a.kind === 'arrow') path(`M${x} ${y} Q${x+w/2-h*.14} ${y+h/2+w*.14} ${x+w} ${y+h}`,color,weight,true)
      else if (a.kind === 'rect') svgEl('rect',{...style,x:Math.min(x,x+w),y:Math.min(y,y+h),width:Math.abs(w),height:Math.abs(h),rx:8},ink)
      else if (!a.kind || a.kind === 'ellipse') svgEl('ellipse',{...style,cx:x+w/2,cy:y+h/2,rx:Math.abs(w)/2,ry:Math.abs(h)/2},ink)
      else return false
    } else {
      const index = ++count[type], id = a.id || ({zone:'z',item:'c',label:'l'}[type]+index)
      if (nodes.has(id)) return false
      const node = stage.createDiv({cls:'cs-cv-'+type,attr:{'data-cv-id':id}})
      Object.assign(node.style,{left:x+'px',top:y+'px'})
      node.style.setProperty('--cv-ink',color)
      const scale = type === 'item' ? +(a.scale ?? 1) : 1
      nodes.set(id,{x,y,scale,node})
      if (type === 'zone') {
        const w = +(a.w ?? 280), h = +(a.h ?? 220)
        if (!(w>0 && w<=4096 && h>0 && h<=4096)) return false
        Object.assign(node.style,{width:Math.max(120,w)+'px',height:Math.max(100,h)+'px'})
        node.createSpan({text:a.title || '分组区域'})
      } else if (type === 'item') {
        const lang = (a.lang || 'sketch-sticky').toLowerCase()
        const w = +(a.w ?? 300), z = +(a.z ?? index)
        if (!(w>=140 && w<=1600 && scale>=.25 && scale<=3 && Number.isInteger(z))) return false
        if (!/^sketch-[a-z-]+$/.test(lang) || ['sketch-row','sketch-canvas'].includes(lang)) return false
        Object.assign(node.style,{width:w+'px',zIndex:Math.min(999,Math.max(1,z)),transform:'scale('+scale+')'})
        if (!renderChild(lang,item,node,startLine)) return false
      } else {
        const style = (a.style || 'pill').toLowerCase()
        if (!/^(pill|callout|pin|note|stamp|flag|bubble|circle|tape|text)$/.test(style)) return false
        node.classList.add('is-st-'+style)
        if (style === 'pin') node.createEl('b',{text:a.num || String(index)})
        else if (Object.hasOwn(icons,a.icon)) node.createSpan({text:icons[a.icon]})
        node.createSpan({text:a.text || '随手标注'})
      }
    }
  }
  if (arrows.some(a=>!nodes.has(a.from) || !nodes.has(a.to) || a.from===a.to)) return false

  // Use unscaled geometry so arrows follow expanding cards and survive iframe adoption.
  const baseWidth = width, baseHeight = height
  let zoom, active = 1
  function layout() {
    if (!root.isConnected) return observer.disconnect()
    if (!view.clientWidth) return
    width = baseWidth
    height = baseHeight
    for (const p of nodes.values()) {
      p.w = p.node.offsetWidth*p.scale
      p.h = p.node.offsetHeight*p.scale
      if (p.node.classList.contains('cs-cv-item')) p.node.style.overflow = p.node.offsetHeight>=2400 ? 'auto' : ''
      p.cx = p.x+p.w/2
      p.cy = p.y+p.h/2
      include(p.x+p.w,p.y+p.h)
    }
    for (const {from,to,line,label} of arrows) {
      const a = nodes.get(from), b = nodes.get(to)
      const dx = b.cx-a.cx, dy = b.cy-a.cy
      const across = Math.abs(dx)-(a.w+b.w)/2 >= Math.abs(dy)-(a.h+b.h)/2
      const sx = across ? Math.sign(dx) : 0, sy = across ? 0 : Math.sign(dy)
      const x = a.cx+sx*(a.w/2+3), y = a.cy+sy*(a.h/2+3)
      const u = b.cx-sx*(b.w/2+5), v = b.cy-sy*(b.h/2+5)
      const bend = Math.min(125,Math.abs(across ? u-x : v-y)*.45)
      line.setAttribute('d',`M${x} ${y} C${x+sx*bend} ${y+sy*bend} ${u-sx*bend} ${v-sy*bend} ${u} ${v}`)
      if (label) Object.assign(label.style,{left:(x+u)/2+'px',top:(y+v)/2+'px'})
    }
    const fit = Math.min(1,view.clientWidth/width)
    active = zoom === 'fit' ? fit : zoom ?? Math.max(.85,fit)
    Object.assign(stage.style,{width:width+'px',height:height+'px',transform:'scale('+active+')'})
    Object.assign(paper.style,{width:Math.ceil(width*active)+'px',height:Math.ceil(height*active)+'px'})
    // Keep a full board within a portrait page even after zooming in.
    const print = Math.min(1,620/width,840/height)
    paper.style.setProperty('--cv-print',print)
    paper.style.setProperty('--cv-w',Math.ceil(width*print)+'px')
    paper.style.setProperty('--cv-h',Math.ceil(height*print)+'px')
    caption.textContent = view.scrollWidth>view.clientWidth ? '左右滑动' : '自由画板'
    percent.textContent = Math.round(active*100)+'%'
    smaller.disabled = active<=.25
    larger.disabled = active>=2
  }
  function control(text,title,action) {
    const button = tools.createEl('button',{text,attr:{type:'button',title,'aria-label':title}})
    button.onclick = ()=>{zoom=action();layout()}
    return button
  }
  const caption = tools.createSpan({text:'自由画板'})
  control('适宽','适合宽度',()=>'fit')
  control('原大','原始大小',()=>1)
  const smaller = control('−','缩小',()=>Math.max(.25,active-.25))
  const percent = tools.createEl('output')
  const larger = control('+','放大',()=>Math.min(2,active+.25))
  const observer = new ResizeObserver(layout)
  observer.observe(view)
  for (const {node} of nodes.values()) observer.observe(node)
  box.append(root)
  return true
}
