// The reader and the field editor use the same column order.
const dataCharts = {
  'sketch-dual-line': ['双线趋势图','甲','乙'],
  'sketch-donut': ['环形图','数量'],
  'sketch-grouped-bar': ['分组柱状图','甲','乙'],
  'sketch-waterfall': ['瀑布图','变化'],
  'sketch-funnel': ['转化漏斗图','人数'],
  'sketch-bubble': ['气泡图','横轴','纵轴','规模'],
  'sketch-dumbbell': ['哑铃图','改前','改后'],
  'sketch-stacked-area': ['堆叠面积图','甲','乙','丙'],
  'sketch-treemap': ['矩形树图','数量'],
  'sketch-bullet': ['子弹图','实际','目标'],
  'sketch-band': ['区间带图','下限','均值','上限'],
  'sketch-boxplot': ['箱线图','最小','Q1','中位','Q3','最大']
}

function dataChartFields(name) {
  if (Object.hasOwn(dataCharts,name)) return dataCharts[name].slice(1)
}

function renderDataChart(name,source,box) {
  if (isEngineeringChart(name,source)) return renderEngineeringChart(name,source,box)
  const fields=dataChartFields(name)
  if (!fields) return false
  const kind=name.slice(7), keys={标题:'title',副标题:'subtitle',单位:'unit',系列:'series'}
  const meta=Object.create(null), labels=[], data=[]
  const split=s=>s.split(/[,，]/).map(v=>v.trim())
  for (const line of source.split('\n')) {
    if (!line.trim() || /^\s*(?:#|\/\/)/.test(line)) continue
    const [label,value]=splitKeyValue(line)||[]
    if (!label || !value) return false
    const key=Object.hasOwn(keys,label)?keys[label]:label.toLowerCase()
    if (['title','subtitle','unit','series'].includes(key)) {
      if (meta[key]) return false
      meta[key]=value
    } else {
      const parts=split(value)
      if (parts.length!==fields.length || parts.some(v=>!/^[-+]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(v))) return false
      labels.push(label)
      data.push(parts.map(Number))
    }
  }
  const cols=meta.series?split(meta.series):fields, n=data.length
  if (!n || n>48 || cols.length!==fields.length || cols.some(v=>!v)) return false
  const values=data.flat(), first=data.map(r=>r[0]), sum=a=>a.reduce((v,x)=>v+x,0)
  const sorted=a=>a.every((x,i)=>!i || x>=a[i-1])
  const time=['dual-line','stacked-area','band'].includes(kind)
  if (values.some(v=>!Number.isFinite(v) || (v!==0 && Math.abs(v)<1e-300)) || !Number.isFinite(sum(values.map(Math.abs))*10)) return false
  if ((time || kind==='waterfall') && n<2) return false
  if (['band','boxplot'].includes(kind) && !data.every(sorted)) return false
  if (['donut','treemap','funnel','stacked-area','bullet'].includes(kind) && values.some(v=>v<0)) return false
  if (['donut','treemap','funnel'].includes(kind) && !sum(first)) return false
  if (kind==='funnel' && !sorted(first.slice().reverse())) return false
  if (kind==='bubble' && data.some(r=>r[2]<=0)) return false

  const wrap=box.createDiv({cls:'cs-plot cs-data-chart'})
  const title=meta.title || dataCharts[name][0], unit=meta.unit||''
  const head=wrap.createDiv({cls:'sketch-inkplot-head'})
  head.createSpan({cls:'sketch-inkplot-title',text:title})
  const subtitle=[meta.subtitle,unit].filter(Boolean).join(' · ')
  if (subtitle) head.createSpan({cls:'sketch-inkplot-sub',text:subtitle})
  const scroll=wrap.createDiv({cls:'cs-data-scroll'})
  const horizontal=['donut','dumbbell','bullet','funnel'].includes(kind)
  const wide=time || ['grouped-bar','waterfall','boxplot'].includes(kind)
  const count=kind==='waterfall'?n+1:n
  const w=wide?Math.max(410,78+count*(time?48:63)):410
  const height=horizontal?Math.max(220,n*38+14):220
  const svg=svgEl('svg',{viewBox:`0 0 ${w} ${height}`,role:'group','aria-label':title},scroll)
  if (w>410) svg.style.minWidth=w*.78+'px'
  const defs=svgEl('defs',{},svg), uid=nextUid()
  const ink='var(--text-normal)', sub='var(--text-muted)', grid='var(--cs-line-mid)', paper='var(--cs-card-bg)'
  const colors=['#87cfaf','#91baf0','#f6c478','#c6b3eb','#f39c88']
  const edge=i=>['#268467','#477ebf','#b87924','#8865b6','#c45e4b'][i%5]
  const fill=i=>`url(#${uid}-${i%5})`
  colors.forEach((color,i)=>{
    const pat=svgEl('pattern',{id:uid+'-'+i,width:6,height:6,patternUnits:'userSpaceOnUse',patternTransform:'rotate(38)'},defs)
    svgEl('rect',{width:6.2,height:6.2,fill:color},pat)
    svgEl('path',{d:'M1 0V6',stroke:edge(i),opacity:.34},pat)
  })

  const format=x=>Number(x.toPrecision(10)).toLocaleString('en-US',{maximumSignificantDigits:10})
  const short=x=>Math.abs(x)>=10000 || (x!==0 && Math.abs(x)<.001)?x.toExponential(1):String(+x.toFixed(3))
  const pct=(v,t)=>+(100*(v/t)).toFixed(1)+'%'
  const cut=(s,len)=>Array.from(s).length>len?Array.from(s).slice(0,len-1).join('')+'…':s
  const legend=wrap.createDiv({cls:'cs-data-key'})
  function key(s,i) {
    const item=legend.createSpan()
    if (i!=null) item.createEl('i',{attr:{style:`background:${colors[i]};border-color:${edge(i)}`}})
    item.createSpan({text:s})
  }
  const footer=wrap.createDiv({cls:'cs-data-foot'})
  const readout=footer.createEl('output',{text:'轻触图形查看数值'})
  function point(i,info) {
    const msg=info || labels[i]+' · '+data[i].map((v,j)=>cols[j]+' '+format(v)+unit).join(' / ')
    const g=svgEl('g',{tabindex:0,role:'img','aria-label':msg},svg)
    const show=()=>{readout.textContent=msg}
    g.onfocus=g.onpointerenter=g.onclick=show
    return g
  }
  function text(g,x,y,s,anchor='middle',color=sub,sz=14,bold=false) {
    svgEl('text',{x,y,'text-anchor':anchor,'font-size':sz,fill:color,'font-weight':bold?650:500},g).textContent=s
  }
  function path(g,d,stroke,fill='none',width=1.6,dash) {
    return svgEl('path',{d,stroke,fill,'stroke-width':width,'stroke-dasharray':dash,
      'stroke-linecap':'round','stroke-linejoin':'round'},g)
  }
  const line=(g,x,y,u,v,col=grid,t=1,dash)=>path(g,`M${x} ${y}L${u} ${v}`,col,'none',t,dash)
  const dot=(g,cx,cy,r,fill,stroke)=>svgEl('circle',{cx,cy,r,fill,stroke,'stroke-width':2},g)
  const bar=(g,x,y,width,height,i,rx=3)=>svgEl('rect',{x,y,width,height,rx,
    fill:i==null?'transparent':fill(i),stroke:i==null?'none':edge(i),'stroke-width':1.4},g)

  const left=56,right=w-22,top=18,base=188
  function scale(a,from,to) {
    const min=Math.min(0,...a), max=Math.max(0,...a)
    const p=10**Math.floor(Math.log10((max-min||1)/4)) || Number.MIN_VALUE
    const step=[1,1.25,1.5,2,2.5,3,4,5,6,8,10].map(x=>x*p).find(v=>v*4>=max-min)
    const lo=Math.floor(min/step), hi=Math.ceil(max/step)||(!lo?1:0)
    const at=v=>from+(v/step-lo)/(hi-lo)*(to-from)
    for(let i=lo;i<=hi;i++){
      const v=i*step,b=at(v),label=short(v)
      if (from===base) {
        line(svg,left,b,right,b,grid,i?1:1.6,i?'3 5':'')
        text(svg,left-7,b+5,label,'end',sub,label.length>5?10:13)
      } else {
        line(svg,b,top,b,base,grid,1,'3 5')
        text(svg,b,base+21,label)
      }
    }
    return at
  }
  const axis=a=>scale(a,base,top)
  if (time) {
    const stacked=kind==='stacked-area',band=kind==='band'
    const x=i=>left+i*(right-left)/(n-1),y=axis(stacked?data.map(sum):values)
    const points=a=>a.map((v,i)=>x(i)+' '+y(v))
    const curve=a=>'M'+points(a).join('L')
    const area=(low,high,i,alpha)=>path(svg,curve(high)+'L'+points(low).reverse().join('L')+'Z','none',colors[i])
      .setAttribute('opacity',alpha)
    if (stacked) {
      let low=Array(n).fill(0)
      cols.forEach((s,j)=>{
        const high=low.map((v,i)=>v+data[i][j])
        area(low,high,j,.75)
        path(svg,curve(high),edge(j))
        key(s,j)
        low=high
      })
    } else {
      if (band) {
        area(first,data.map(r=>r[2]),1,.35)
        key(cols[0]+' 至 '+cols[2],1)
      } else area(Array(n).fill(0),first,0,.18)
      cols.forEach((s,j)=>{
        if (band && j!==1) return
        path(svg,curve(data.map(r=>r[j])),edge(j),'none',2.7,!band&&j?'6 5':'')
        key(s,j)
      })
    }
    data.forEach((r,i)=>{
      const g=point(i)
      text(g,x(i),base+23,cut(labels[i],3))
      if (!stacked) r.forEach((v,j)=>{
        if (!band || j===1) dot(g,x(i),y(v),4,paper,edge(j))
      })
      bar(g,x(i)-20,0,40,base)
    })
  } else if (kind==='grouped-bar'||kind==='boxplot'||kind==='waterfall') {
    const boxplot=kind==='boxplot',fall=kind==='waterfall'
    let level=0
    const levels=first.map(v=>(level+=v))
    const y=axis(fall?levels:values),step=(right-left)/count
    if (fall) {
      key('增加',0);key('减少',4);key('期末',1)
      levels.push(level)
    } else if (boxplot) key('箱体为中间 50% · 横线为中位数')
    else cols.forEach((s,i)=>key(s,i))
    levels.forEach((total,i)=>{
      const x=left+step*(i+.5),last=i===n
      const g=point(i,fall?(last?'期末':labels[i])+' · '+format(last?total:first[i])+unit+
        (i&&!last?' / 结余 '+format(total)+unit:''):null)
      text(g,x,base+23,last?'期末':cut(labels[i],4))
      if (fall) {
        const from=i&&!last?levels[i-1]:0,v=total-from, roof=Math.min(y(total),y(from))
        if (!last) line(g,x+17,y(total),x+step-17,y(total),sub,1,'3 3')
        bar(g,x-17,roof,34,Math.abs(y(total)-y(from)),last?1:v<0?4:0)
        text(g,x,roof-6,(i&&!last&&v>0?'+':'')+short(v),'middle',ink,12,true)
      } else if (boxplot) {
        const [a,q,m,p,b]=data[i].map(y)
        line(g,x,a,x,b,edge(i),1.6)
        for (const v of [a,b]) line(g,x-11,v,x+11,v,edge(i),1.6)
        bar(g,x-20,p,40,q-p,i)
        line(g,x-20,m,x+20,m,ink,2.5)
      } else data[i].forEach((v,j)=>bar(g,x+(j?3:-26),Math.min(y(v),y(0)),23,Math.abs(y(v)-y(0)),j))
      bar(g,x-step/2,0,step,base)
    })
  } else if (kind==='bubble') {
    const x=scale(first,left,right),y=axis(data.map(r=>r[1]))
    const cap=Math.max(...data.map(r=>r[2]))
    data.map((r,i)=>[...r,i]).sort((a,b)=>b[2]-a[2]).forEach(([u,v,k,i])=>{
      dot(point(i),x(u),y(v),17*Math.sqrt(k/cap),fill(i),edge(i)).setAttribute('fill-opacity',.8)
    })
    key('横轴 '+cols[0]+' · 纵轴 '+cols[1]+' · 面积 '+cols[2])
  } else if (kind==='donut') {
    const total=sum(first),cy=height/2
    let start=-Math.PI/2
    const at=(a,r)=>[98+r*Math.cos(a),cy+r*Math.sin(a)].join(' ')
    first.forEach((v,i)=>{
      const span=v/total*Math.PI*2,gap=Math.min(.017,span/5),a=start+gap,b=start+span-gap
      start+=span
      const arc=(r,dir,p)=>`A${r} ${r} 0 ${b-a>Math.PI?1:0} ${dir} ${at(p,r)}`
      const g=point(i,labels[i]+' · '+format(v)+unit+' / '+pct(v,total)),y=cy+(i-(n-1)/2)*38
      if (v) path(g,`M${at(a,88)}${arc(88,1,b)}L${at(b,56)}${arc(56,0,a)}Z`,edge(i),fill(i))
      bar(g,205,y-7,14,14,i)
      text(g,229,y+5,cut(labels[i],7),'start',ink)
      text(g,405,y+5,pct(v,total),'end',ink,15,true)
    })
    text(svg,98,cy,short(total),'middle',ink,21,true)
    text(svg,98,cy+22,unit?'合计（'+cut(unit,3)+'）':'合计')
  } else if (kind==='treemap') {
    const total=sum(first)
    function tile(ids,x,y,w,h) {
      if (ids.length===1) {
        const i=ids[0],v=first[i]
        const g=point(i,labels[i]+' · '+format(v)+unit+' / '+pct(v,total))
        bar(g,x+1,y+1,Math.max(.2,w-2),Math.max(.2,h-2),i,4)
        if (w>40 && h>24) {
          const len=Math.floor((w-6)/15),both=h>50 && short(v).length*9<w-4
          text(g,x+w/2,y+h/2+(both?-4:5),cut(labels[i],len),'middle','#183830',15,true)
          if (both) text(g,x+w/2,y+h/2+17,short(v),'middle','#183830')
        }
        return
      }
      const t=sum(ids.map(i=>first[i]))
      let k=1,z=first[ids[0]]
      while (k<ids.length-1 && z+first[ids[k]]/2<t/2) z+=first[ids[k++]]
      const a=ids.slice(0,k),b=ids.slice(k),p=z/t
      if (w>h) {tile(a,x,y,w*p,h);tile(b,x+w*p,y,w*(1-p),h)}
      else {tile(a,x,y,w,h*p);tile(b,x,y+h*p,w,h*(1-p))}
    }
    tile(first.map((v,i)=>i).filter(i=>first[i]).sort((a,b)=>first[b]-first[a]),0,0,w,height)
    key('合计 '+format(total)+unit)
  } else {
    const min=Math.min(0,...values),max=Math.max(0,...values)
    const x=v=>90+240*((v-min)/(max-min||1))
    data.forEach(([a,b],i)=>{
      const y=height/2+(i-(n-1)/2)*Math.min(45,(height-8)/n)
      if (kind==='funnel') {
        const g=point(i,labels[i]+' · '+format(a)+unit+' / 占首层 '+pct(a,first[0]))
        const p=a/first[0]*96,q=(first[i+1]??a)/first[0]*96
        path(g,`M${99-p} ${y-15}H${99+p}L${99+q} ${y+15}H${99-q}Z`,edge(i),fill(i))
        text(g,207,y+5,cut(labels[i],5),'start',ink)
        text(g,341,y+5,short(a),'end',ink,13,true)
        text(g,409,y+5,pct(a,first[0]),'end',sub,13)
      } else {
        const g=point(i)
        text(g,1,y+5,cut(labels[i],5),'start',ink)
        if (kind==='dumbbell') {
          line(g,90,y,330,y,grid,1,'3 3')
          line(g,x(a),y,x(b),y,sub,2.5)
          dot(g,x(a),y,7,fill(1),edge(1))
          dot(g,x(b),y,6,fill(0),edge(0))
          text(g,407,y+5,(b>a?'+':'')+short(b-a),'end',ink,13,true)
        } else {
          line(g,90,y,330,y,grid,16)
          bar(g,90,y-7,x(a)-90,14,0)
          line(g,x(b),y-12,x(b),y+12,ink,3)
          text(g,407,y+5,short(a),'end',ink,13,true)
        }
      }
    })
    if (kind==='funnel') key('占首层比例')
    else if (kind==='bullet') {key(cols[0],0);key('竖线 · '+cols[1])}
    else {key(cols[0],1);key(cols[1],0);key('右侧为差值')}
  }
  if (!legend.childElementCount) legend.remove()
  dataChartExport(footer,svg,title,subtitle,legend)
  return true
}

// Resolve theme colors before detaching the SVG from its document.
function dataChartExport(footer,svg,title,subtitle,legend) {
  const framed=window.self!==window.top
  const button=footer.createEl('button',{attr:{type:'button'},text:framed?'复制 SVG':'导出 SVG'})
  button.onclick=async()=>{
    const copy=svg.cloneNode(true),view=svg.viewBox.baseVal
    const style=getComputedStyle(svg),w=view.width
    copy.removeAttribute('style')
    copy.setAttribute('font-family','system-ui, sans-serif')
    copy.querySelectorAll('[tabindex]').forEach(g=>g.removeAttribute('tabindex'))
    copy.querySelectorAll('[fill],[stroke]').forEach(el=>{
      for (const name of ['stroke','fill']) {
        const key=el.getAttribute(name)?.match(/^var\((--[\w-]+)\)$/)?.[1]
        if (key) el.setAttribute(name,style.getPropertyValue(key).trim())
      }
    })
    const ink=style.getPropertyValue('--text-normal').trim()
    const caption=(s,y,size)=>{
      svgEl('text',{x:0,y,fill:ink,'font-size':size},copy).textContent=s
    }
    const heading=[title,subtitle].filter(Boolean).join(' · ')
    const lines=(s,size)=>Array.from(s.matchAll(new RegExp('.{1,'+Math.floor(w/size)+'}','gu')),m=>m[0])
    const headingLines=lines(heading,16)
    const top=headingLines.length*22+16
    headingLines.forEach((s,i)=>caption(s,22*(i+1)-top,16))
    let bottom=view.height
    for (const item of legend.children) {
      const color=item.querySelector('i')?.style.backgroundColor
      for (const s of lines(item.textContent,15)) {
        bottom+=21
        if (color) svgEl('rect',{x:0,y:bottom-11,width:11,height:11,rx:2,fill:color},copy)
        svgEl('text',{x:18,y:bottom,fill:ink,'font-size':13},copy).textContent=s
      }
    }
    const h=top+bottom+32
    copy.setAttribute('viewBox',`-16 ${-top-16} ${w+32} ${h}`)
    copy.setAttribute('width',w+32)
    copy.setAttribute('height',h)
    copy.prepend(svgEl('rect',{x:-16,y:-top-16,width:w+32,height:h,fill:style.getPropertyValue('--cs-card-bg').trim()}))
    const xml=new XMLSerializer().serializeToString(copy)
    if (framed) {
      try {
        await navigator.clipboard.writeText(xml)
        button.textContent='已复制'
        setTimeout(()=>button.textContent='复制 SVG',1600)
      } catch {
        const field=footer.querySelector('textarea') || footer.createEl('textarea',{attr:{readonly:'', 'aria-label':'复制 SVG 源码'}})
        field.value=xml
        field.select()
        field.onblur=()=>field.remove()
      }
    } else {
      const link=document.createElement('a')
      link.download=title.replace(/[\\/:*?"<>|]/g,'-').slice(0,80)+'.svg'
      link.href=URL.createObjectURL(new Blob([xml],{type:'image/svg+xml'}))
      link.click()
      setTimeout(()=>URL.revokeObjectURL(link.href),30000)
    }
  }
}
