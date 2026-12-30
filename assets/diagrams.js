// Offline Mermaid subset. Keep unsupported statements in the source view.
// Build off-document. Labels are always text, never markup or SVG attributes.
function renderDiagram(source, box) {
  if (typeof source!=='string' || !source || source.length > 24000 || /^[ \t]*%%\s*\{/m.test(source)) return false
  const lines = source.split(/\r?\n/).map(s=>s.trim()).filter(s=>s && !s.startsWith('%%'))
  const sequence = /^sequenceDiagram\s*;?$/i.test(lines[0])
  if (!sequence && !/^(?:flowchart|graph)(?:\s|;|$)/i.test(lines[0])) return false
  const doc = box.ownerDocument
  const svg = doc.createElementNS('http://www.w3.org/2000/svg','svg')
  const measure = doc.createElement('canvas').getContext('2d')
  const title = sequence ? '时序图' : '流程图'
  const el = (name,attrs,parent=svg) => {
    const child = doc.createElementNS(svg.namespaceURI,name)
    for (const [key,value] of Object.entries(attrs)) child.setAttribute(key,value)
    parent.append(child)
    return child
  }
  const rect = (x,y,width,height,cls,rx=7,parent) => el('rect',{x,y,width,height,rx,class:cls},parent)
  const path = (d,cls,parent) => el('path',{d,class:cls},parent)
  const text = (x,y,value,cls='',parent) => {
    el('text',{x,y:y+5,class:cls},parent).textContent=value
  }
  const clean = value => value.trim().replace(/^"(.*)"$/,'$1')
  const widthOf = (s,size=14) => {
    measure.font='650 '+size+'px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif'
    return Math.ceil(measure.measureText(s).width)
  }
  function arrow(d,x,y,angle,kind,parent) {
    const g = el('g',{class:'dg-edge'+(kind.includes('-.') || kind.startsWith('-->') && sequence ? ' dg-dash' : kind==='==>' ? ' dg-heavy' : '')},parent)
    path(d,'dg-line',g)
    const tip = (a,b,r) => {
      const open=sequence && !kind.endsWith('>>')
      const p=path('M-8,-4 L0,0 L-8,4'+(open?'':' Z'),open?'dg-open':'dg-tip',g)
      p.setAttribute('transform','translate('+a+' '+b+') rotate('+r+')')
    }
    if (kind.endsWith('>')) tip(x,y,angle)
    if (kind==='<-->') {
      const [a,b]=d.slice(1).split(' ')[0].split(',')
      tip(a,b,angle+180)
    }
  }
  function flowchart() {
    const statements=[]
    for (const line of lines) {
      let start=0,quoted=false
      for (let i=0;i<=line.length;i++) {
        if (line[i]==='"') quoted=!quoted
        if (i===line.length || line[i]===';' && !quoted) {
          const statement=line.slice(start,i).trim()
          if (statement) statements.push(statement)
          start=i+1
        }
      }
      if (quoted) return false
    }
    const head = statements.shift().match(/^(?:graph|flowchart)(?:\s+(TD|TB|BT|LR|RL))?$/i)
    if (!head || !statements.length || statements.length>200) return false
    const dir=(head[1]||'LR').toUpperCase(), horizontal=dir==='LR'||dir==='RL', reverse=dir==='BT'||dir==='RL'
    const nodes=new Map(), edges=[]
    const shapes=[['((', '))'],['([', '])'],['[[', ']]'],['[',']'],['(',')'],['{','}']]
    for (let s of statements) {
      let prev,kind,label
      while (s) {
        const id=s.match(/^[\p{L}\p{M}\p{N}_]+(?:-[\p{L}\p{M}\p{N}_]+)*/u)?.[0]
        if (!id || id==='end') return false
        s=s.slice(id.length).trimStart()
        if (!nodes.has(id)) nodes.set(id,{name:id,index:nodes.size})
        const node=nodes.get(id)
        const shape=shapes.find(([open])=>s.startsWith(open))
        if (shape) {
          const [open,close]=shape
          const stop=s.indexOf(close,open.length)
          if (stop<0) return false
          const value=s.slice(open.length,stop).trim()
          if (!value || value.startsWith('"')!==value.endsWith('"')) return false
          node.name=clean(value)
          node.shape=open
          s=s.slice(stop+close.length).trimStart()
        }
        if (prev) edges.push({from:prev,to:node,kind,label})
        if (!s) break
        const edge=s.match(/^(-->|-\.->|==>|---|<-->)(?:\s*\|([^|]+)\|)?|^--(.+?)-->/)
        if (!edge || edges.length>=160 || nodes.size>96) return false
        kind=edge[1]||'-->'
        label=clean(edge[2]||edge[3]||'')
        s=s.slice(edge[0].length).trimStart()
        if (!s) return false
        prev=node
      }
    }
    if (nodes.size>96) return false
    // Work in rank and cross axes. Reserve separate outside lanes for cycles
    // and edges skipping a rank, so they never run through intermediate cards.
    const remaining=new Set(nodes.values()), ranks=[]
    let depth=28, span=0
    while (remaining.size) {
      const row=[...remaining].filter(n=>!edges.some(e=>e.to===n && remaining.has(e.from)))
      if (!row.length) row.push(remaining.values().next().value)
      let cross=0, extent=0, gap=horizontal?44:58
      for (const n of row) {
        remaining.delete(n)
        n.rank=ranks.length
        n.parts=n.name.split(/<br\s*\/?>/i)
        n.w=Math.max(68,...n.parts.map(t=>widthOf(t,15)+32))
        n.h=24+20*n.parts.length
        if (n.shape==='{') { n.w=n.w*1.48+10; n.h*=1.95 }
        if (n.shape==='((') n.h=n.w=Math.max(n.w,n.h)
        n.major=horizontal?n.w:n.h
        const minor=horizontal?n.h:n.w
        n.v=cross+minor/2
        cross+=minor+38
        extent=Math.max(extent,n.major)
        if (horizontal) for (const e of edges) if (e.from===n && e.label) gap=Math.max(gap,widthOf(e.label)+46)
      }
      for (const n of row) n.u=depth+extent/2
      ranks.push({row,cross:cross-38,start:depth,end:depth+extent,gap})
      depth+=extent+gap
      span=Math.max(span,cross-38)
    }
    depth=ranks.at(-1).end+28
    for (const r of ranks) for (const n of r.row) n.v+=(span-r.cross)/2+15
    const point=(u,v)=>horizontal?[reverse?depth-u:u,v]:[v,reverse?depth-u:u]
    const labels=el('g',{})
    let lane=span+15, over=0
    const angle={LR:0,RL:180,TD:90,TB:90,BT:-90}[dir]
    const edgesGroup=el('g',{})
    svg.prepend(edgesGroup)
    for (const {from:a,to:b,kind,label} of edges) {
      const r=ranks[a.rank], t=ranks[b.rank], first=point(a.u+a.major/2,a.v), last=point(b.u-b.major/2,b.v)
      const mid=r.end+r.gap/2
      let d='M'+first+' ', pos
      const w=label?widthOf(label)+16:0
      if (b.rank===a.rank+1) {
        d+='C'+point(mid,a.v)+' '+point(mid,b.v)+' '+last
        pos=point(mid,(a.v+b.v)/2)
      } else {
        const start=r.end+17,end=t.start-17
        lane+=horizontal?36:Math.max(38,w/2+16)
        d+='L'+point(start,a.v)+' L'+point(start,lane)+' L'+point(end,lane)+' L'+point(end,b.v)+' L'+last
        pos=point((start+end)/2,lane)
        if (!horizontal) lane+=w/2
      }
      arrow(d,...last,angle,kind,edgesGroup)
      if (label) {
        const [x,y]=pos
        over=Math.max(over,w/2-x,x+w/2-(horizontal?depth:lane+15))
        rect(x-w/2,y-12,w,24,'dg-tag',6,labels)
        text(x,y,label,'dg-label',labels)
      }
    }
    for (const n of nodes.values()) {
      const [x,y]=point(n.u,n.v), a=n.w/2,b=n.h/2
      const g=el('g',{class:'dg-node dg-tone'+(n.index%4),transform:'translate('+x+' '+y+')'})
      if (n.shape==='{') path('M0,'+(-b)+' L'+a+',0 L0,'+b+' L'+(-a)+',0 Z','dg-card',g)
      else if (n.shape==='((') el('circle',{r:a,class:'dg-card'},g)
      else {
        rect(-a,-b,n.w,n.h,'dg-card',n.shape==='(['?b:n.shape==='('?15:10,g)
        if (n.shape==='[[') path('M'+(8-a)+','+(-b)+'v'+n.h+' M'+(a-8)+','+(-b)+'v'+n.h,'dg-line',g)
      }
      n.parts.forEach((part,i)=>text(0,(i-(n.parts.length-1)/2)*20,part,'',g))
    }
    return [-over,0,(horizontal?depth:lane+15)+over*2,horizontal?lane+15:depth]
  }
  function sequenceDiagram() {
    const people=new Map(), rows=[], frames=[]
    let number=0, y=74, frame
    const person=id=>{
      if (!people.has(id)) people.set(id,{label:id,index:people.size})
      return people.get(id)
    }
    for (const s of lines.slice(1)) {
      if (/^autonumber$/i.test(s)) { number=1; continue }
      const branch=s.match(/^(alt|else|opt|loop|end)(?:\s+(.+))?$/i)
      if (branch) {
        const kind=branch[1].toLowerCase()
        y+=16
        if (kind==='end') {
          if (!frame || branch[2]) return false
          frame.bottom=y
          frame=null
          continue
        }
        if (kind==='else') {
          if (frame?.kind!=='alt') return false
        } else {
          if (frame) return false
          frame={top:y,kind,sections:[]}
          frames.push(frame)
        }
        const section={kind,label:branch[2]||'',y}
        frame.sections.push(section)
        rows.push(section)
        y+=32
        continue
      }
      const p=s.match(/^(actor|participant)\s+([^\s,:]+)(?:\s+as\s+(.+))?$/i)
      if (p) {
        Object.assign(person(p[2]),{actor:p[1].toLowerCase()==='actor',label:clean(p[3]||p[2])})
        continue
      }
      const active=s.match(/^(activate|deactivate)\s+([^\s,:]+)$/i)
      if (active) {
        rows.push({activate:active[1].toLowerCase()==='activate',subject:person(active[2]),y})
        continue
      }
      const note=s.match(/^note\s+(over|left of|right of)\s+([^\s,:]+)(?:\s*,\s*([^\s,:]+))?\s*:\s*(.+)$/i)
      const msg=s.match(/^([^\s,:<>]+?)\s*(--?>>?)\s*([+-]?)([^\s,:<>]+)\s*:\s*(.+)$/)
      if (!note && !msg) return false
      const a=person(note?note[2]:msg[1]), b=person(note?note[3]||note[2]:msg[4])
      const parts=(note?note[4]:msg[5]).split(/<br\s*\/?>/i)
      const w=Math.max(...parts.map(t=>widthOf(t)))+22
      y+=parts.length*19+(note?26:29)
      if (note) rows.push({a,b,parts,w,y,note:note[1].toLowerCase()})
      else {
        rows.push({a,b,parts,w,y,kind:msg[2],num:number?number++:0})
        if (msg[3]) rows.push({activate:msg[3]==='+',subject:msg[3]==='+'?b:a,y})
        if (a===b) y+=19
      }
    }
    if (frame || !people.size || people.size>36 || rows.length>200) return false
    const wires=el('g',{}), bars=el('g',{})
    let last, left=0, right=0
    for (const p of people.values()) {
      const w=Math.max(92,widthOf(p.label,15)+32)
      p.x=last?last.x+Math.max((last.w+w)/2+42,170):w/2+12
      for (const r of rows) {
        if (!r.a || !r.kind) continue
        const other=r.a===p?r.b:r.b===p?r.a:null
        if (other && other.index<p.index) p.x=Math.max(p.x,other.x+r.w+(r.num?40:10))
        if (r.a===r.b && r.a===last) p.x=Math.max(p.x,last.x+r.w+60)
      }
      p.w=w
      last=p
      const g=el('g',{class:'dg-node dg-tone'+(p.index%4)})
      if (p.actor) {
        el('circle',{cx:p.x,cy:14,r:7,class:'dg-person'},g)
        path('M'+p.x+',21 v11 l-9,9 m9,-9 l9,9 M'+(p.x-12)+',26 h24','dg-person',g)
        text(p.x,55,p.label,'',g)
      } else {
        rect(p.x-w/2,14,w,44,'dg-card',11,g)
        text(p.x,36,p.label,'',g)
      }
      path('M'+p.x+',67 V'+(y+27),'dg-life',wires)
      right=p.x+w/2+12
    }
    let activeAtBranch
    for (const r of rows) {
      const {a,b,y,w,parts,subject}=r
      if (!a && r.kind) {
        if (r.kind==='alt') activeAtBranch=[...people.values()].filter(p=>p.start)
        if (r.kind==='else') for (const p of activeAtBranch) if (!p.start) p.start=y
        right=Math.max(right,left+widthOf(r.label)+88)
        continue
      }
      if (subject) {
        if (r.activate===!!subject.start) return false
        if (r.activate) subject.start=y-5
        else {
          rect(subject.x-6,subject.start,12,y-subject.start+5,'dg-bar',3,bars)
          subject.start=0
        }
        continue
      }
      const h=parts.length*19
      let x=(a.x+b.x)/2
      if (r.note) {
        if (r.note==='left of') x-=w/2+14
        if (r.note==='right of') x+=w/2+14
        rect(x-w/2,y-h-9,w,h+12,'dg-note')
      } else {
        const sign=b.x>a.x?1:-1
        const from=a.x+sign*(a.start?7:0), to=b.x-sign*(b.start?7:0)
        if (a===b) {
          x=a.x+32+w/2
          arrow('M'+a.x+','+y+' h'+(w+36)+' v19 H'+to,to,y+19,180,r.kind)
        } else {
          arrow('M'+from+','+y+' H'+to,to,y,sign>0?0:180,r.kind)
          if (r.num) x+=sign*12
        }
        if (r.num) {
          const cx=a.x+(a===b?16:sign*18), cy=y-h/2-6
          el('circle',{cx,cy,r:11,class:'dg-number'})
          text(cx,cy,String(r.num),'dg-index')
        }
      }
      left=Math.min(left,x-w/2-12)
      right=Math.max(right,x+w/2+12)
      parts.forEach((t,i)=>text(x,y-h+4+i*19,t))
    }
    if ([...people.values()].some(p=>p.start)) return false
    for (const f of frames) {
      rect(left+4,f.top,right-left-8,f.bottom-f.top,'dg-frame',11,wires)
      for (const s of f.sections) {
        if (s.kind==='else') path('M'+(left+4)+','+s.y+' H'+(right-4),'dg-frame',wires)
        rect(left+10,s.y+5,65+widthOf(s.label),24,'dg-kind',6)
        text(left+34,s.y+17,s.kind,'dg-label')
        text(left+69+widthOf(s.label)/2,s.y+17,s.label,'dg-label')
      }
    }
    return [left,0,right-left,y+34]
  }
  const bounds=sequence?sequenceDiagram():flowchart()
  if (!bounds || bounds[2]>32000 || bounds[3]>32000) return false
  svg.setAttribute('viewBox',bounds.join(' '))
  svg.setAttribute('width',Math.ceil(bounds[2]))
  svg.setAttribute('height',Math.ceil(bounds[3]))
  svg.setAttribute('role','img')
  svg.setAttribute('aria-label',title)
  svg.setAttribute('aria-roledescription',sequence?'sequenceDiagram':'flowchart')
  const frame=doc.createElement('div'), scroll=doc.createElement('div')
  frame.className='mermaid'
  scroll.className='dg-scroll'
  scroll.tabIndex=0
  scroll.setAttribute('aria-label',title+'，可滚动查看')
  scroll.append(svg)
  const fit=doc.createElement('button')
  fit.type='button'
  fit.textContent='放大'
  fit.setAttribute('aria-label','放大'+title)
  fit.addEventListener('click',()=>{
    const enlarged=scroll.classList.toggle('dg-large')
    fit.textContent=enlarged?'适宽':'放大'
    fit.setAttribute('aria-label',fit.textContent+title)
    svg.setAttribute('width',Math.ceil(bounds[2]*(enlarged?1.32:1)))
    svg.setAttribute('height',Math.ceil(bounds[3]*(enlarged?1.32:1)))
  })
  frame.append(scroll,fit)
  box.append(frame)
  return true
}
