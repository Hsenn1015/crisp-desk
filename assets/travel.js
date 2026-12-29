/* MIT License

Copyright (c) 2023 Phosphor Icons

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
const TRANSIT_ICONS = {
  rail: 'M184,24H72A32,32,0,0,0,40,56V184a32,32,0,0,0,32,32h8L65.6,235.2a8,8,0,1,0,12.8,9.6L100,216h56l21.6,28.8a8,8,0,1,0,12.8-9.6L176,216h8a32,32,0,0,0,32-32V56A32,32,0,0,0,184,24ZM72,40H184a16,16,0,0,1,16,16v64H56V56A16,16,0,0,1,72,40ZM184,200H72a16,16,0,0,1-16-16V136H200v48A16,16,0,0,1,184,200ZM96,172a12,12,0,1,1-12-12A12,12,0,0,1,96,172Zm88,0a12,12,0,1,1-12-12A12,12,0,0,1,184,172Z',
  flight: 'M224,216a8,8,0,0,1-8,8H72a8,8,0,1,1,0-16H216A8,8,0,0,1,224,216Zm24-80v24a8,8,0,0,1-8,8H61.07a39.75,39.75,0,0,1-38.31-28.51L8.69,92.6A16,16,0,0,1,24,72h8a8,8,0,0,1,5.65,2.34L59.32,96H81.81l-9-26.94A16,16,0,0,1,88,48h8a8,8,0,0,1,5.66,2.34L147.32,96H208A40,40,0,0,1,248,136Zm-16,0a24,24,0,0,0-24-24H144a8,8,0,0,1-5.65-2.34L92.69,64H88l12.49,37.47A8,8,0,0,1,92.91,112H56a8,8,0,0,1-5.66-2.34L28.69,88H24l14.07,46.9a23.85,23.85,0,0,0,23,17.1H232Z',
  hotel: 'M216,72H32V48a8,8,0,0,0-16,0V208a8,8,0,0,0,16,0V176H240v32a8,8,0,0,0,16,0V112A40,40,0,0,0,216,72ZM32,88h72v72H32Zm88,72V88h96a24,24,0,0,1,24,24v48Z',
}

// Project locally. A route joins stops from the same day, never separate itineraries.
function drawTripMap(group, stops, sketch) {
  const sheet=group.createDiv({cls:'trip-sheet',attr:{'aria-hidden':'true'}})
  group.firstElementChild.after(sheet)
  const minLat=Math.min(...stops.map(s=>s.a)), maxLat=Math.max(...stops.map(s=>s.a))
  const minLng=Math.min(...stops.map(s=>s.b)), maxLng=Math.max(...stops.map(s=>s.b))
  const midLat=(minLat+maxLat)/2, midLng=(minLng+maxLng)/2
  const cos=Math.cos(midLat*Math.PI/180)
  const span=Math.max((maxLng-minLng)*cos/70,(maxLat-minLat)/37)
  const scale=span?1/span:0
  const scaleY=maxLat===minLat?0:Math.min(scale*1.3,37/(maxLat-minLat))
  const svg=svgEl('svg',{viewBox:'0 0 100 50',preserveAspectRatio:'none'},sheet)
  const points=stops.map(s=>({...s,x:sketch?10+s.a*.8:50+(s.b-midLng)*cos*scale,
    y:sketch?10+s.b*.3:25+(midLat-s.a)*scaleY}))
  let prev
  for (const point of points) {
    const {x,y,item,place,index}=point
    const color=item.parentElement.style.getPropertyValue('--trip-accent')
    if (prev && index>1) {
      const bend=Math.min(4,Math.hypot(prev.x-x,prev.y-y)*.12)
      const d=`M${prev.x} ${prev.y} Q${(prev.x+x)/2} ${(prev.y+y)/2-bend} ${x} ${y}`
      svgEl('path',{d,stroke:color,'vector-effect':'non-scaling-stroke'},svg)
    }
    prev=point
    const pin=sheet.createDiv({cls:'trip-pin',text:String(index)})
    pin.style.setProperty('--trip-accent',color)
    pin.style.left=x+'%'
    pin.style.top=y*2+'%'
    if (x<50) pin.classList.add('is-west')
    pin.dataset.place=place
    if (points.length>16 || points.some(p=>p!==point && Math.abs(p.x-x)<22 && Math.abs(p.y-y)<1.6)) pin.classList.add('is-compact')
    if (group!==item.parentElement) continue
    const highlight=()=>{
      sheet.querySelector('.is-active')?.classList.remove('is-active')
      pin.classList.add('is-active')
    }
    item.onpointerenter=item.onfocus=highlight
  }
}

// Reject ambiguous data so the reader can show the source.
function renderTravel(name, source, box) {
  const card = document.createElement('section')
  const props = Object.create(null), rows = []
  const transit = name === 'sketch-transit'
  const aliases = {
    标题:'title', 副标题:'subtitle', sub:'subtitle', 预算:'budget', 主币种:'base', 汇率:'rates', 列数:'cols',
    模式:'mode', 类型:'type', style:'type', 风格:'type', 车次:'code', 航班:'code', no:'code', 日期:'date',
    出发:'from', 入住:'from', 到达:'to', 退房:'to', fromsub:'from-sub', tosub:'to-sub',
    出发详情:'from-sub', 到达详情:'to-sub', 时长:'duration', 晚数:'duration', dur:'duration',
    信息:'meta', 票价:'price', 价格:'price', hotel:'title', 酒店:'title', 地址:'address', addr:'address', 颜色:'color'
  }
  const keys = {
    'sketch-transit':'type title code date from from-sub to to-sub duration price meta address color',
    'sketch-budget':'title budget base rates',
    'sketch-packing':'title cols',
    'sketch-map':'title subtitle mode tiles tile frame 底图 瓦片 边框 装裱 style'
  }
  if (!Object.hasOwn(keys, name)) return false
  const allowed = keys[name].split(' ')
  for (const [index,rawLine] of source.split(/\r?\n/).entries()) {
    const line=rawLine.trim()
    if (!line || /^(#|\/\/)/.test(line)) continue
    const pair = splitKeyValue(line)
    if (!pair || (!transit && (line.includes('|') || /^(?:---|[-*+]?\s*\[)/.test(line)))) {
      rows.push({index,line})
      continue
    }
    const raw = pair[0].toLowerCase()
    if (transit && /^(ref|seat|订单号|确认码|座位|房号)$/.test(raw)) continue
    const key = allowed.includes(raw) ? raw : aliases[raw]
    if (!allowed.includes(key) || key in props || !pair[1]) return false
    props[key] = pair[1]
  }
  card.className = 'trip ' + name
  const add = (node, cls, text) => node.createDiv({cls:'trip-' + cls, text})
  const tint = (node, c) => node.style.setProperty('--trip-accent', colorTokenToCss(c))
  const head = add(card,'head')
  const fields = line => line.split('|').map(s=>s.trim())
  const toggle = line => line.replace(/^(\s*(?:[-*+]\s*)?)(?:\[([ xX])\])?/,
    (_,prefix,mark)=>prefix+(mark===undefined?'[x] ':mark===' '?'[x]':'[ ]'))
  const palette = ['blue','mint','wheat','lilac','coral']
  const p = props
  if (transit) {
    const kind = (p.type || '').toLowerCase()
    const hotel = kind === 'hotel'
    if (rows.length || !['rail','flight','hotel'].includes(kind) || (!hotel && (!p.from || !p.to)) || (hotel && !p.title)) return false
    if (p.color && !normalizeColor(p.color)) return false
    tint(card, normalizeColor(p.color || (hotel ? 'mint' : 'blue')))
    const label = {rail:'铁路',flight:'航班',hotel:'住宿'}[kind]
    card.dataset.type=kind
    const mode=add(head,'mode')
    const icon=svgEl('svg',{viewBox:'0 0 256 256',fill:'currentColor','aria-hidden':'true'},mode)
    svgEl('path',{d:TRANSIT_ICONS[kind]},icon)
    mode.append([label,!hotel && p.code].filter(Boolean).join(' '))
    if (p.title) add(head,'name',p.title)
    if (p.date) add(head,'muted',p.date)
    if (p.from || p.to || p.duration) {
      const route = add(card,'route')
      const clocks = !hotel && [p['from-sub'],p['to-sub']].every(t=>/^\d{1,2}[:：]\d{2}$/.test(t))
      const end = (key,caption) => {
        const part = add(route,'end')
        const detail = [hotel && caption,p[key+'-sub']].filter(Boolean).join(' · ')
        if (clocks) add(part,'time',detail)
        add(part,clocks?'station':'title',p[key] || '待定')
        if (!clocks && detail) add(part,'muted',detail)
      }
      end('from','入住')
      const link=add(route,'link')
      if (p.duration) add(link,'duration',p.duration)
      add(link,'line')
      end('to','退房')
    }
    if (p.address) add(card,'muted',p.address)
    const meta=(p.meta || '').split('|').map(s=>s.trim()).filter(s=>s && !/^(?:ref\b|seat\b|订单号|确认码|座位|房号)/i.test(s))
    if (meta.length || p.price) {
      const foot = add(card,'foot')
      if (kind==='flight') {
        for (const field of meta) {
          const pair=field.match(/^(\S+)\s+(.+)$/)
          const part=add(foot,'field')
          if (pair) add(part,'muted',pair[1])
          add(part,'label',pair ? pair[2] : field)
        }
      } else add(foot,'muted',meta.join(' · '))
      if (p.price) add(foot,'amount',p.price)
    }
    if (kind==='flight' && p.code) {
      const stub=add(card,'stub')
      stub.setAttribute('aria-hidden','true')
      add(stub,'muted',p.from+' → '+p.to)
      add(stub,'title',p.code)
    }
  } else if (name === 'sketch-budget') {
    const base = (p.base || 'CNY').toUpperCase()
    if (!rows.length || !/^[A-Z]{3}$/.test(base)) return false
    // Fixed point: convert each amount with its supplied rate, then round once to cents.
    function fixed(raw, places) {
      const parts = raw.split('.')
      if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/.test(raw) || raw.length > 30 || (parts[1] || '').length > places) return null
      return BigInt(parts[0].replaceAll(',','') + (parts[1] || '').padEnd(places,'0'))
    }
    const money = n => (n/100n).toLocaleString('en-US') + (n%100n ? '.' + String(n%100n).padStart(2,'0') : '')
    const cap = fixed(p.budget || '0',2)
    if (cap === null) return false
    const rates = new Map([[base,100000000n]])
    if (p.rates) for (const pair of p.rates.split(/[,，;]/)) {
      const m = pair.trim().match(/^([A-Za-z]{3})\s*[=:]\s*([\d.]+)$/)
      if (!m || !fixed(m[2],8) || rates.has(m[1].toUpperCase())) return false
      rates.set(m[1].toUpperCase(),fixed(m[2],8))
    }
    const symbol=({CNY:'¥',JPY:'¥',USD:'$',EUR:'€'})[base] || ''
    add(head,'label',(p.title || '旅行预算')+' · '+(cap?'预算 '+symbol+money(cap)+' ':'')+base)
    let total = 0n, paid = 0n
    const sum = add(head,'foot'), bar = add(card,'bar'), legend=add(card,'legend')
    const cats=new Map()
    for (const [i,{index,line}] of rows.entries()) {
      const item=line.replace(/^[-*+]\s*(?=\[[ xX]\])/,'')
      const cells = fields(item.replace(/^\[[ xX]\]\s*/,''))
      const cat = cells.shift()
      const color = cells.length === 3 ? normalizeColor(cells.shift()) : palette[i%5]
      if (!cat || !color || cells.length !== 2 || !cells[0]) return false
      const match = cells[1].match(/^([\d,.]+)\s*([a-zA-Z]{3})?$/)
      if (!match) return false
      const currency = (match[2] || base).toUpperCase()
      const cents = fixed(match[1],2)
      if (cents === null || !rates.has(currency)) return false
      const value = (cents * rates.get(currency) + 50000000n)/100000000n
      let done = /^\[[xX]\]/.test(item)
      total += value
      if (done) paid += value
      if (!cats.has(cat)) cats.set(cat,{value:0n,color})
      const category=cats.get(cat)
      category.value+=value
      const row = add(card,'cost')
      tint(row,category.color)
      add(row,'entry',cells[0]).title=cat
      const amount=add(row,'amount',symbol+money(value))
      // Preserve source coordinates and the unconverted value for inline editors.
      amount.cost = {index, value:match[1], currency}
      if (currency!==base) add(amount,'original',money(cents)+' '+currency)
      const status=row.createEl('button',{attr:{type:'button','aria-label':cells[0]+' 已付',title:'切换预估与已付，仅更新记录'}})
      const paint=()=>{
        status.className=done?'trip-paid':'trip-estimate'
        status.textContent=done?'已付':'预估'
        status.setAttribute('aria-pressed',done)
      }
      paint()
      status.onclick=()=>{
        if (box.commitLine) return box.commitLine(index,toggle)
        done=!done
        paid+=done?value:-value
        paidLabel.textContent='已付 '+money(paid)
        paint()
      }
    }
    add(sum,'title',symbol+money(total))
    const paidLabel=add(sum,'paid','已付 '+money(paid))
    if (cap) add(sum,cap < total ? 'over' : 'paid',cap < total ? '超支 '+money(total-cap) : '结余 '+money(cap-total))
    for (const [cat,{value,color}] of cats) {
      const part=add(bar,'segment')
      tint(part,color)
      part.style.flexGrow=String(value)
      const percent=total?Math.round(100*Number(value)/Number(total)):0
      tint(add(legend,'tag',cat+' '+percent+'%'),color)
    }
    if (!total) bar.hidden=true
  } else {
    const map = name === 'sketch-map'
    const sketch = p.mode === 'sketch'
    if (!rows.length || (map && p.mode && !sketch && p.mode !== 'real') || (p.cols && !/^[1-4]$/.test(p.cols))) return false
    add(head,'label',p.title || (map ? '路线站点' : '打包清单'))
    if (p.subtitle) add(head,'muted',p.subtitle)
    const routes=new Map()
    const track=map?null:add(card,'track')
    const groups = add(card,map ? 'stops' : 'groups')
    groups.style.setProperty('--trip-cols',p.cols || '2')
    let group, count = 0
    for (const {line,index} of rows) {
      const start = line.startsWith('---')
      if (start || !group) {
        if (group && group.children.length < 2) return false
        const cells = start ? fields(line.replace(/^-+\s*/,'')) : [map ? '路线' : '必带物品']
        const color = cells[1] ? normalizeColor(cells[1]) : palette[groups.children.length%5]
        if (!color || !cells[0] || cells.length > 2) return false
        group = add(groups,'group')
        if (map) routes.set(group,[])
        tint(group,color)
        add(group,'tag',cells[0])
        if (start) continue
      }
      count++
      if (map) {
        const [place,coords,cat,time,...notes] = fields(line)
        const pair = coords?.match(/^(-?\d+(?:\.\d+)?)\s*[,，\s]\s*(-?\d+(?:\.\d+)?)$/)
        if (!place || place.startsWith('@') || !pair) return false
        const a=+pair[1], b=+pair[2]
        const item = add(group,'stop')
        item.tabIndex=0
        const index=routes.get(group).length+1
        routes.get(group).push({a,b,item,place,index})
        add(item,'index',String(index))
        add(item,'entry',place).title=coords
        add(item,'muted',[cat,time].filter(Boolean).join(' · '))
        if (notes.length) add(item,'note',notes.join(' | '))
      } else {
        const item = line.replace(/^[-*+]\s*/,'')
        const check = item.match(/^\[([xX ])\]\s*(.*)$/)
        if (!item || (item.startsWith('[') && !check?.[2])) return false
        const row=group.createEl('button',{attr:{type:'button',role:'checkbox'}})
        row.createSpan({text:check ? check[2] : item})
        const paint=packed=>{
          row.className=packed?'trip-packed':'trip-todo'
          row.setAttribute('aria-checked',packed)
        }
        paint(!!check && check[1]!==' ')
        row.onclick=()=>{
          if (box.commitLine) return box.commitLine(index,toggle)
          paint(row.classList.contains('trip-todo'))
          updatePacking()
        }
      }
    }
    if (group.children.length < 2) return false
    function updatePacking() {
      const done=groups.querySelectorAll('.trip-packed').length, pct=Math.round(100*done/count)
      head.querySelector('.trip-stat').textContent='已装入 '+done+' / '+count+' 件（'+pct+'%）'
      track.firstElementChild.style.width=pct+'%'
      for (const g of groups.children)
        g.querySelector('.trip-count').textContent=g.querySelectorAll('.trip-packed').length+'/'+(g.childElementCount-1)
    }
    if (map) {
      const stops=[...routes.values()].flat()
      // Obsidian also uses sketch mode with geographic coordinates.
      const local=sketch && stops.every(({a,b})=>a>=0 && b>=0 && a<=100 && b<=100 && Number.isInteger(a))
      if (!local && stops.some(({a,b})=>Math.abs(a)>90 || Math.abs(b)>180)) return false
      card.dataset.frame=p.frame || p['边框'] || p['装裱'] || 'washi'
      add(card,'credit','离线示意 · '+count+' 站')
      for (const [g,points] of routes) drawTripMap(g,points,local)
      if (routes.size>1) {
        card.classList.add('day-view')
        const tabs=add(head,'switch')
        tabs.classList.add('day-switch')
        const overview=add(groups,'overview')
        add(overview,'tag','全部')
        groups.prepend(overview)
        drawTripMap(overview,stops,local)
        for (const g of groups.children) {
          g.id=nextUid()
          g.classList.add('day-panel')
          const button=tabs.createEl('button',{text:g.firstElementChild.textContent,attr:{type:'button','aria-controls':g.id}})
          if (g!==overview) button.style.setProperty('--trip-accent',g.style.getPropertyValue('--trip-accent'))
          button.onclick=()=>{
            for (const el of tabs.children) el.setAttribute('aria-pressed',el===button)
            for (const panel of groups.children) panel.classList.toggle('is-current',panel===g)
          }
        }
        tabs.firstElementChild.click()
      }
    } else {
      add(head,'stat')
      add(track,'fill')
      for (const g of groups.children) add(g.firstElementChild,'count')
      updatePacking()
    }
  }
  box.append(card)
  return true
}
