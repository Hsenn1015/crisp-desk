// Crisp Sketch diagrams. Attach only after every row has been checked.
function renderPlot(name, source, box) {
  const keys = {
    'sketch-heatmap':'title cols theme unit labels',
    'sketch-quadrant':'title subtitle tr tl bl br',
    'sketch-gantt':'style title subtitle cols today',
    'sketch-mindmap':'',
    'sketch-cycle':'center subtitle'
  }
  if (!Object.hasOwn(keys,name)) return false
  const fields = keys[name].split(' ')
  const aliases = new Map(Object.entries({
    标题:'title', 副标题:'subtitle', sub:'subtitle', 周期:'subtitle', 列数:'cols', 列:'cols', 刻度:'cols', columns:'cols',
    色系:'theme', color:'theme', 单位:'unit', 图例:'labels', 数据:'data', 右上:'tr', 左上:'tl', 左下:'bl', 右下:'br',
    风格:'style', 样式:'style', now:'today', 今日:'today', 中心:'center'
  }))
  const meta = {}, rows = []
  for (const [index,raw] of source.split(/\r?\n/).entries()) {
    const line = raw.trim()
    if (!line || /^(#|\/\/)/.test(line)) continue
    const [label,value] = splitKeyValue(line) || []
    let key = aliases.get(label?.toLowerCase()) || label?.toLowerCase()
    if (name==='sketch-cycle' && key==='title') key='center'
    if (fields.includes(key)) {
      if (!value || Object.hasOwn(meta,key)) return false
      meta[key] = value
    } else if (name==='sketch-heatmap' && key==='data') {
      if (!value) return false
      rows.push(value)
    } else if (name==='sketch-gantt') rows.push({index,line})
    else rows.push(name==='sketch-mindmap' ? raw.replace(/\t/g,'  ') : line)
  }
  if (!rows.length || rows.length>512) return false
  const card = document.createElement('div')
  card.className = 'cs-plot '+name
  const add = (parent,cls,text) => parent.createDiv({cls,text})
  const list = text => text.split(/[,，|]/).map(s=>s.trim())
  const bullet = text => text.trim().replace(/^[-*+]\s+/,'')
  const ink = i => colorTokenToCss(normalizeColor(null,i))
  if (name==='sketch-quadrant' && (meta.title || meta.subtitle)) {
    const head = add(card,'sketch-inkplot-head')
    if (meta.title) add(head,'sketch-inkplot-title',meta.title)
    if (meta.subtitle) add(head,'sketch-inkplot-sub',meta.subtitle)
  }

  if (name==='sketch-heatmap') {
    const cols = Number(meta.cols || 14)
    const labels = list(meta.labels || '未打卡,浅度,常规,深度,★ 里程碑突破')
    if (!/^\d+$/.test(meta.cols || '14') || cols<4 || cols>28 || labels.length<2 || labels.length>5 || labels.includes('')) return false
    if (meta.theme && !/^(mint|blue|薄荷|蓝|蓝色)$/i.test(meta.theme)) return false
    if (/^(blue|蓝|蓝色)$/i.test(meta.theme)) card.classList.add('is-blue')
    if (rows.some(s=>!/^[0-4\s,，|]+$/.test(s) || !/[0-4]/.test(s))) return false
    const cells = rows.join('').replace(/[^0-4]/g,'')
    if (cells.length>2048) return false
    const unit = meta.unit || '天'
    const main = add(card,'sketch-heatmap-main')
    main.style.setProperty('--cols',cols)
    if (cols<=8) card.classList.add('hm-short')
    if (meta.title) add(main,'sketch-heatmap-title',meta.title)
    const grid = add(main,'sketch-heatmap-grid')
    const foot = add(main,'sketch-heatmap-foot')
    const hover = add(foot,'sketch-heatmap-hover',`共 ${cells.length} ${unit} · 轻触查看明细`)
    const scale = add(foot,'sketch-heatmap-scale','少')
    for (let i=0;i<5;i++) scale.createSpan({cls:'hm-'+i})
    scale.append('多')
    let run=0, best=0, active=0, peaks=0
    for (const [i,level] of [...cells].entries()) {
      run = level==='0' ? 0 : run+1
      best = Math.max(best,run)
      if (run) active++
      if (level==='4') peaks++
      const title = `第 ${i+1} ${unit} · ${labels[level] || 'Lv.'+level}`
      grid.createEl('i',{cls:'hm-'+level,attr:{title,'data-idx':i,'aria-label':title}})
    }
    const inspect = e => { if (e.target.title) hover.textContent=e.target.title }
    grid.addEventListener('pointerover',inspect)
    grid.addEventListener('click',inspect)
    const stats = add(card,'sketch-heatmap-stats')
    function stat(label,value,color) {
      const col = stats.createDiv()
      add(col,'sketch-heatmap-stat-label',label)
      add(col,'sketch-heatmap-stat-val is-'+color,value)
    }
    stat(run?'当前连胜':'最长连胜',(run||best)+' '+unit,'mint')
    stat('打卡完成率',(active*100/cells.length).toFixed(1)+'%','blue')
    stat(peaks?'里程碑突破':'累计打卡',peaks?`★ ${peaks} 次`:active+' '+unit,'coral')
  } else if (name==='sketch-quadrant') {
    if (rows.length>48) return false
    const plot = add(card,'is-quadrant')
    for (const [corner,caption] of Object.entries({tl:'战略大工程',tr:'★ 速赢杠杆（立即做）',bl:'低效陷阱',br:'日常优化'}))
      add(plot,'qp-'+corner).createSpan({text:meta[corner] || caption})
    const legend = add(card,'qp-legend')
    const points = []
    for (const [i,line] of rows.entries()) {
      const [label,val] = splitKeyValue(line) || []
      const m = val?.match(/^(\d+(?:\.\d+)?)(?:\s*[,，]\s*|\s+)(\d+(?:\.\d+)?)(?:\s+([^\s*]+))?\s*(\*)?$/)
      if (!m || +m[1]>100 || +m[2]>100) return false
      const color = normalizeColor(m[3] || (m[4]?'coral':null),i,true)
      if (!color) return false
      const x=+m[1], y=+m[2], title=`${label} (${x}, ${y})`
      const pt = add(plot,'sk-pt'+(m[4]?' is-hi':''))
      pt.title=title
      pt.style.left=(6+x*.88)+'%'
      pt.style.top=(19+(100-y)*.62)+'%'
      if (y<15 || (y>=50 && y<73)) pt.classList.add('qp-above')
      pt.style.setProperty('--dot',colorTokenToCss(color))
      pt.createSpan({text:label})
      pt.createEl('b',{text:String(i+1)})
      const item = legend.createSpan({text:(i+1)+' '+title})
      item.style.setProperty('--dot',colorTokenToCss(color))
      // Dense and narrow plots use a numbered legend instead of colliding labels.
      const half = estimateTextWidth(label,12)/2
      const px = (6+x*.88)*4.3
      if (px<half || px+half>430 || points.some(p=>Math.abs(p.y-y)<23 && Math.abs(p.px-px)<half+p.half+5))
        card.classList.add('qp-dense')
      points.push({px,y,half})
    }
  } else if (name==='sketch-gantt') {
    const cols = list(meta.cols || 'W1,W2,W3,W4,W5,W6')
    const style = (meta.style || 'vellum').toLowerCase()
    if (!['vellum','blueprint'].includes(style) || cols.length<2 || cols.length>12 || cols.includes('')) return false
    const valid = n => n>=1 && n<=cols.length+1
    const pct = n => (n-1)*100/cols.length+'%'
    if (meta.today && (!/^\d+(?:\.\d+)?$/.test(meta.today) || !valid(+meta.today))) return false
    card.classList.add('is-st-'+style)
    card.style.setProperty('--gt-cols',cols.length)
    if (meta.today) card.style.setProperty('--gt-today',(+meta.today-1)/cols.length)
    for (const pos of ['tl','tr','bl','br']) add(card,'cs-gt-crop is-'+pos)
    const head=add(card,'cs-gt-head')
    const label=add(head,'cs-gt-hleft')
    add(label,'cs-gt-kicker',style==='blueprint'?'BLUEPRINT SCHEDULE · 工程排期蓝图':'DRAFTING SCHEDULE · 建筑师描图纸排期')
    if (meta.title) add(label,'cs-gt-title',meta.title)
    if (meta.subtitle) add(label,'cs-gt-sub',meta.subtitle)
    const summary = add(head,'cs-gt-cartouche')
    const board = add(add(card,'cs-gt-scroll'),'cs-gt-board')
    const ruler = add(board,'cs-gt-ruler-row')
    add(ruler,'cs-gt-col-head','WORKSTREAM')
    for (const column of cols) add(ruler,'cs-gt-ruler-cell',column)
    const body = add(board,'cs-gt-body')
    if (meta.today) add(body,'cs-gt-today','TODAY').title='今日 '+meta.today
    let total=0, count=0
    const isProgress=/^[+-]?\d+(?:\.\d+)?%?$/
    for (const {index,line} of rows) {
      if (/^---/.test(line)) {
        const group = line.replace(/^-+\s*/,'')
        if (!group) return false
        add(body,'cs-gt-group',group)
        continue
      }
      const [label,range,...parts] = line.split('|').map(s=>s.trim())
      const m = range?.match(/^(\d+(?:\.\d+)?)(?:\s*(\.\.|-|~|to|,)\s*(\d+(?:\.\d+)?))?$/i)
      if (!label || !m) return false
      const start=+m[1], end=!m[2]?start:m[2]===','?start+Number(m[3]):+m[3]
      if (!valid(start) || !valid(end) || start>end) return false
      let progress, color, milestone = start===end
      const notes = []
      for (const part of parts.filter(Boolean)) {
        const token = normalizeColor(part,count,false)
        if (isProgress.test(part)) {
          if (progress!==undefined) return false
          progress=parseFloat(part)
          if (progress<0 || progress>100) return false
        } else if (token) {
          if (color) return false
          color=token
        } else {
          if (part.startsWith('*')) milestone=true
          notes.push(part.replace(/^\*\s*/,''))
        }
      }
      progress ??= 50
      const row = add(body,'cs-gt-row')
      row.style.setProperty('--bar-c',color ? colorTokenToCss(color) : ink(count))
      const task = add(row,'cs-gt-name',label)
      if (notes.length) add(task,'cs-gt-name-note',notes.join(' · '))
      const lane = add(row,'cs-gt-lane')
      const bar = lane.createEl('button',{cls:milestone?'cs-gt-milestone':'cs-gt-bar',attr:{type:'button'}})
      bar.style.left = pct(start)
      if (!milestone) bar.style.width=(end-start)*100/cols.length+'%'
      const fill=milestone?null:bar.createSpan({cls:'cs-gt-bar-fill'})
      const value=(milestone || (end-start)/cols.length<.14?row:bar).createSpan({cls:'cs-gt-bar-pct'})
      const next=n=>n===100?0:milestone?100:Math.min(100,n+25)
      const paint=()=>{
        bar.title=`${label} · ${range} · ${progress}% · ${milestone?'切换里程碑状态':progress===100?'重置进度':'推进至 '+next(progress)+'%'}`
        bar.setAttribute('aria-label',bar.title)
        value.textContent=progress+'%'
        if (milestone) bar.classList.toggle('is-done',progress===100)
        else fill.style.width=progress+'%'
      }
      paint()
      bar.onclick=()=>{
        if (box.commitLine) return box.commitLine(index,raw=>{
          const fields=raw.split('|')
          const i=fields.findIndex((s,j)=>j>=2 && isProgress.test(s.trim()))
          if (i<0) fields.splice(2,0,' '+next(50)+' ')
          else fields[i]=fields[i].replace(/[+-]?\d+(?:\.\d+)?/,n=>next(+n))
          return fields.join('|')
        })
        total+=next(progress)-progress
        progress=next(progress)
        paint()
        updateSummary()
      }
      total+=progress
      count++
    }
    if (!count) return false
    const ring = svgEl('svg',{viewBox:'0 0 36 36',class:'cs-gt-ring','aria-hidden':true},summary)
    const arc=svgEl('circle',{cx:18,cy:18,r:14,fill:'none',stroke:'currentColor','stroke-width':3,pathLength:100,transform:'rotate(-90 18 18)'},ring)
    const stats = add(summary,'cs-gt-stat')
    const average=add(stats,'cs-gt-stat-val')
    add(stats,'cs-gt-stat-lbl',count+' 项任务')
    function updateSummary() {
      const avg=Math.round(total/count)
      average.textContent=avg+'%'
      arc.setAttribute('stroke-dasharray',avg+' 100')
    }
    updateSummary()
  } else if (name==='sketch-mindmap') {
    if (rows.length<2 || rows.length>96) return false
    const indent = s => s.length-s.trimStart().length
    const root = indent(rows[0]), first = indent(rows[1])
    if (first<=root) return false
    const branches = []
    let second
    for (const row of rows.slice(1)) {
      const label = bullet(row), depth = indent(row)
      if (depth===first) branches.push({label,children:[]})
      else {
        second ??= depth
        if (depth<first || depth!==second) return false
        branches.at(-1).children.push(label)
      }
    }
    // Equal grid rows let the Bézier endpoints follow wrapped labels without measuring the DOM.
    const units = b => Math.max(1,b.children.length)
    const height = branches.reduce((n,b)=>n+units(b),0)
    const grid = add(card,'mm-grid')
    grid.style.gridTemplateRows = `repeat(${height},1fr)`
    const links = svgEl('svg',{viewBox:`0 0 100 ${height}`,preserveAspectRatio:'none','aria-hidden':true},grid)
    const connect = (x,y,to,end,stroke) => {
      const mid = (x+to)/2
      svgEl('path',{d:`M${x} ${y} C${mid} ${y}, ${mid} ${end}, ${to} ${end}`,fill:'none',stroke,'stroke-width':1.6,'vector-effect':'non-scaling-stroke'},links)
    }
    add(grid,'mm-node mm-root',bullet(rows[0])).style.gridArea='1 / 1 / -1'
    let cursor=0
    for (const [i,b] of branches.entries()) {
      const y=cursor+units(b)/2
      connect(24,height/2,31,y,ink(i))
      const node=add(grid,'mm-node mm-branch',b.label)
      node.style.gridArea=`${cursor+1} / 3 / span ${units(b)}`
      node.style.setProperty('--branch',ink(i))
      for (const [j,leaf] of b.children.entries()) {
        connect(56,y,62,cursor+j+.5,ink(i))
        add(grid,'mm-node mm-leaf',leaf).style.gridArea=`${cursor+j+1} / 5`
      }
      cursor+=units(b)
    }
  } else {
    const n = rows.length
    if (n<3 || n>6) return false
    const long = rows.some(s=>estimateTextWidth(s,12)>145)
    const caption = estimateTextWidth(meta.center || '',12)>115 || estimateTextWidth(meta.subtitle || '',12)>115
    const wheel = add(card,'cyc-wheel')
    const center = add(caption?card:wheel,caption?'cyc-caption':'cyc-core',meta.center || '增长飞轮')
    if (caption) card.prepend(center)
    add(center,'cyc-sub',meta.subtitle || '↻ 正循环')
    const svg = svgEl('svg',{viewBox:'0 0 100 100',preserveAspectRatio:'none','aria-hidden':true},wheel)
    const arc = a => [50+34*Math.cos(a),50+36*Math.sin(a)]
    const step=2*Math.PI/n
    for (const [i,line] of rows.entries()) {
      const a = i*step-Math.PI/2
      const [x,y] = arc(a)
      const node = add(wheel,'cyc-node',long ? String(i+1) : bullet(line))
      node.style.left=x+'%'
      node.style.top=y+'%'
      node.style.setProperty('--branch',ink(i))
      const end = arc(a+step)
      svgEl('path',{d:`M${x} ${y} A34 36 0 0 1 ${end}`,fill:'none',stroke:ink(i),'stroke-width':1.8,'vector-effect':'non-scaling-stroke'},svg)
      const mid = a+step/2
      const [mx,my] = arc(mid)
      const arrow = add(wheel,'cyc-arrow')
      arrow.style.left=mx+'%'
      arrow.style.top=my+'%'
      arrow.style.color=ink(i)
      arrow.style.transform=`translate(-50%,-50%) rotate(${mid+Math.PI/2}rad)`
    }
    if (long) {
      const steps = card.createEl('ol',{cls:'cyc-steps'})
      for (const line of rows) steps.createEl('li',{text:bullet(line)})
    }
  }
  box.append(card)
  return true
}
