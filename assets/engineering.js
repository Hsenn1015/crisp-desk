// Keep the measured values distinct from thresholds and deployment events.
const engineeringCharts={
  'sketch-trace':['请求链路图','服务','层级','开始偏移','耗时','状态'],
  'sketch-loadcurve':['压测曲线','QPS','P50 延迟','P99 延迟','5xx 错误率'],
  'sketch-postmortem':['事故复盘图','时间','入口 QPS','P99 延迟','5xx 错误率','DB 连接池'],
  'sketch-combo':['堆叠柱线组合图','季度','甲','乙','丙','环比'],
  'sketch-boxplot':['箱线蜂群分布图','名称','原始样本']
}

function isEngineeringChart(name,source) {
  return Object.hasOwn(engineeringCharts,name) &&
    (name!=='sketch-boxplot' || /^\s*mode\s*[:：]\s*samples\s*$/mi.test(source))
}

// Only the explicit sample mode may use a colon in place of the vertical bar.
// Match the original spans as well so editing never rewrites the separator.
function sampleFields(line) {
  return line.match(/^\s*(?!(?:title|subtitle|unit|mode)\s*[:：])([^:：|]+?)\s*[:：]\s*([^|]+?)\s*$/id)
}

function engineeringData(name,source) {
  const kind=name.slice(7), meta={events:[]}, rows=[], parents=[]
  const split=s=>s.split(/[,，]/).map(v=>v.trim())
  const number=s=>/^[-+]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(s)?Number(s):NaN
  const valid=v=>Number.isFinite(v) && (v===0 || (Math.abs(v)>=1e-100 && Math.abs(v)<1e100))
  const minute=s=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(s)?Number(s.slice(0,2))*60+Number(s.slice(3)):NaN
  const keys={trace:['unit'],loadcurve:['sla','zones'],postmortem:['event','window'],combo:['unit','series'],boxplot:['unit','mode']}
  for (const raw of source.split('\n')) {
    const line=raw.trim()
    if (!line || /^(?:#|\/\/)/.test(line)) continue
    const [key='',value]=splitKeyValue(line)||[], field=key.toLowerCase()
    if (['title','subtitle',...keys[kind]].includes(field)) {
      if (!value || Object.hasOwn(meta,field)) return
      if (field==='event') {
        const [clock,label,...rest]=value.split('|').map(s=>s.trim())
        if (!label || rest.length || meta.events.length>=6) return
        meta.events.push({time:minute(clock),label})
      } else meta[field]=value
      continue
    }
    const sample=kind==='boxplot' && sampleFields(line)
    const [label,...parts]=sample?sample.slice(1):line.split('|').map(s=>s.trim())
    if (!label || parts.some(s=>!s) || parts.length!==engineeringCharts[name].length-2) return
    const row={label}
    if (kind==='trace') row.status=parts.pop()
    const v=row.v=kind==='boxplot'?split(parts[0]).map(number):parts.map(number)
    if (kind==='combo' && parts[3]==='-') v[3]=null
    if (!v.every(x=>x==null || valid(x)) || v.length>1000) return
    if (kind!=='boxplot' && v.slice(0,3).some(x=>x<0)) return
    if (kind==='trace') {
      const [depth,start,duration]=v, parent=parents[depth-1]
      if (!Number.isInteger(depth) || !duration || depth>parents.length) return
      if (!depth ? rows.length || start : start<parent[0] || start+duration>parent[1]+1e-12) return
      parents.length=depth
      parents.push([start,start+duration])
    } else if (kind==='postmortem' || kind==='loadcurve') {
      const load=kind==='loadcurve'
      row.time=load?number(label):minute(label)
      if (!valid(row.time) || row.time<0 || (rows.length && row.time<=rows[rows.length-1].time)) return
      if (v[2]>100 || (load?v[0]>v[1]:v[3]<0 || v[3]>100)) return
    }
    rows.push(row)
  }
  const n=rows.length
  if (!n || n>96 || (['postmortem','loadcurve','combo'].includes(kind) && n<2)) return
  const cols=meta.series?split(meta.series):engineeringCharts[name].slice(2)
  if (meta.series && (cols.length!==4 || !cols.every(Boolean))) return
  if (meta.sla) {
    meta.sla=number(meta.sla)
    if (!valid(meta.sla) || meta.sla<=0) return
  }
  const inRange=t=>t>=rows[0].time && t<=rows[n-1].time
  for (const key of ['window','zones']) if (meta[key]) {
    const pair=meta[key]=split(meta[key]).map(key==='window'?minute:number)
    if (!pair.every(inRange)) return
    if (key==='zones' && pair.length===1) continue
    if (pair.length!==2 || pair[0]>=pair[1]) return
  }
  if (meta.events.some(e=>!inRange(e.time))) return
  meta.events.sort((a,b)=>a.time-b.time)
  if (kind==='postmortem') meta.units=['','ms','%','%']
  return {meta,rows,cols}
}

function renderEngineeringChart(name,source,box) {
  const data=engineeringData(name,source)
  if (!data) return false
  const {rows,meta}=data, n=rows.length
  const [w,h,draw]={
    'sketch-trace':[900,55+34*n,drawTrace],
    'sketch-postmortem':[900,410,drawPostmortem],
    'sketch-loadcurve':[900,290,drawLoadcurve],
    'sketch-combo':[Math.max(860,200+110*n),390,drawCombo],
    'sketch-boxplot':[900,52+66*n,drawSamples]
  }[name]
  const wrap=box.createDiv({cls:'cs-plot cs-data-chart cs-engineering'})
  const title=meta.title || engineeringCharts[name][0]
  const head=wrap.createDiv({cls:'sketch-inkplot-head'})
  head.createSpan({cls:'sketch-inkplot-title',text:title})
  if (meta.subtitle) head.createSpan({cls:'sketch-inkplot-sub',text:meta.subtitle})
  const scroll=wrap.createDiv({cls:'cs-data-scroll'})
  const svg=svgEl('svg',{viewBox:`0 0 ${w} ${h}`,role:'group','aria-label':title},scroll)
  scroll.style.setProperty('--cs-plot-width',w+'px')
  const ink='var(--text-normal)', sub='var(--text-muted)', grid='var(--cs-line-mid)', paper='var(--cs-card-bg)'
  const colors=['#517fb3','#398572','#bb8a31','#cc6259','#8571b7']
  const defs=svgEl('defs',{},svg), uid=nextUid()
  function pattern(i) {
    const id=uid+'-'+i
    if (!defs.querySelector('#'+id)) {
      const pat=svgEl('pattern',{id,width:7,height:7,patternUnits:'userSpaceOnUse',patternTransform:'rotate(38)'},defs)
      svgEl('rect',{width:7,height:7,fill:colors[i],opacity:.2},pat)
      svgEl('path',{d:'M1 0V7',stroke:colors[i],opacity:.65},pat)
    }
    return `url(#${id})`
  }
  const legend=wrap.createDiv({cls:'cs-data-key'})
  if (name==='sketch-boxplot') legend.createSpan({text:'圆点为原始样本，箱体为 Q1 至 Q3，竖线为中位数，两端为最小值和最大值。'})
  const footer=wrap.createDiv({cls:'cs-data-foot'})
  const readout=footer.createEl('output')
  const hint=new ResizeObserver(()=>{
    readout.textContent=scroll.scrollWidth>scroll.clientWidth+1?'左右滑动看全图，轻触查数值':'轻触图形或按 Tab 查看数值'
  })
  hint.observe(scroll)
  function point(info,select) {
    const g=svgEl('g',{tabindex:0,role:'img','aria-label':info},svg)
    g.onfocus=g.onpointerenter=g.onclick=()=>{hint.disconnect();readout.textContent=info;select?.()}
    return g
  }
  const fmt=v=>Math.abs(v)>=1e6 || (v!==0 && Math.abs(v)<.001)?v.toExponential(2):String(+v.toFixed(3))
  function txt(g,x,y,text,anchor='middle',color=sub,size=14,bold=false) {
    const el=svgEl('text',{x,y,'text-anchor':anchor,'font-size':size,fill:color,'font-weight':bold?650:500},g)
    el.textContent=text
    return el
  }
  const path=(g,d,stroke,fill='none',width=1.6,dash)=>svgEl('path',{d,stroke,fill,'stroke-width':width,
    'stroke-dasharray':dash,'stroke-linecap':'round','stroke-linejoin':'round'},g)
  const line=(g,x,y,u,v,col=grid,t=1,dash)=>path(g,`M${x} ${y}L${u} ${v}`,col,'none',t,dash)
  const rect=(g,x,y,width,height,fill,stroke='none',rx=3)=>svgEl('rect',{x,y,width,height,fill,stroke,rx},g)
  const dot=(g,cx,cy,r,fill,stroke)=>svgEl('circle',{cx,cy,r,fill,stroke,'stroke-width':1.8},g)
  draw({...data,svg,w,h,ink,sub,grid,paper,colors,pattern,fmt,point,txt,line,rect,path,dot})
  dataChartExport(footer,svg,title,meta.subtitle||'',legend)
  return true
}

function drawSamples({svg,w,h,rows,meta,ink,sub,paper,colors,pattern,fmt,point,txt,line,rect,dot}) {
  const left=132, right=w-182, unit=meta.unit||''
  const groups=rows.map(row=>row.v.slice().sort((a,b)=>a-b))
  const domain=groups.flatMap(v=>[v[0],v[v.length-1]])
  const {ticks,y:x}=engineeringScale(domain,right,left)
  for (const v of ticks) {
    line(svg,x(v),9,x(v),h-40)
    txt(svg,x(v),h-15,fmt(v)+unit,'middle',sub,13)
  }
  rows.forEach(({label},i)=>{
    const a=groups[i], n=a.length, y=42+i*66, color=i%colors.length, tone=colors[color]
    function quantile(q) {
      const p=(n-1)*q, k=Math.floor(p)
      return a[k]+(a[Math.ceil(p)]-a[k])*(p-k)
    }
    const [min,q1,median,q3,p95,max]=[0,.25,.5,.75,.95,1].map(quantile)
    const details=[min,q1,median,q3,p95,max].map((v,j)=>['最小','Q1','P50','Q3','P95','最大'][j]+' '+fmt(v)+unit)
    const g=point(label+' · '+details.join(' / ')+' · n='+n)
    rect(g,0,y-31,w,62,'transparent')
    txt(g,left-14,y+5,label,'end',ink,Math.min(14,111/estimateTextWidth(label,1)),true)
    line(g,x(min),y,x(max),y,tone,1.4)
    for (const v of [min,max]) line(g,x(v),y-7,x(v),y+7,tone,1.4)
    rect(g,x(q1),y-14,x(q3)-x(q1),28,pattern(color),tone,4).setAttribute('stroke-width',1.6)
    line(g,x(median),y-14,x(median),y+14,tone,3)
    // Move colliding dots vertically, never change the measured value.
    const end=Array(9).fill(-Infinity)
    a.forEach((v,j)=>{
      const px=x(v), preferred=j%3
      const free=end[preferred]+6<px?preferred:end.findIndex(t=>t+6<px)
      const lane=free<0?j%end.length:free
      end[lane]=px
      const dy=Math.ceil(lane/2)*(lane%2?-6:6)
      const mark=dot(g,px,y+dy,2.9,tone,paper)
      mark.setAttribute('stroke-width',.8)
      svgEl('title',{},mark).textContent=fmt(v)+unit
    })
    const text='P95 '+fmt(p95)+unit+' · n='+n
    txt(g,right+18,y-3,'P50 '+fmt(median)+unit,'start',tone,15,true)
    txt(g,right+18,y+16,text,'start',sub,Math.min(13,158/estimateTextWidth(text,1)))
  })
}

// Round the extent, not the plotted values. Both axes include zero.
function engineeringScale(values,top,base) {
  const lo=Math.min(0,...values), hi=Math.max(0,...values)
  const target=(hi-lo || 1)/4
  const power=10**Math.floor(Math.log10(target))
  const step=[1,1.25,1.5,2,2.5,3,4,5,6,8,10].map(k=>k*power).find(x=>x>=target)
  const a=Math.floor(lo/step), b=Math.ceil(hi/step)||(!a?1:0)
  return {
    y:v=>base-(v/step-a)/(b-a)*(base-top),
    ticks:Array.from({length:b-a+1},(_,i)=>Number(((i+a)*step).toPrecision(10)))
  }
}

function drawCombo(chart) {
  const {svg,w,h,rows,meta,cols,ink,sub,grid,paper,colors,fmt,point,txt,line,rect,path,dot}=chart
  const left=126,right=w-74,step=(right-left)/rows.length,top=43,base=h-173
  const x=i=>left+(i+.5)*step
  const totals=rows.map(({v})=>v[0]+v[1]+v[2]), rates=rows.map(({v})=>v[3])
  const amount=engineeringScale(totals,top,base), valid=rates.filter(r=>r!=null)
  const growth=engineeringScale(valid,top,base), red=colors[3], unit=meta.unit||''
  const pct=r=>r==null?'—':(r>0?'+':'')+fmt(r)+'%'
  const fit=(el,max)=>{
    // Renderers build the SVG before adding it to the document.
    const px=Number(el.getAttribute('font-size'))
    if (estimateTextWidth(el.textContent,px)>max) {
      el.setAttribute('textLength',max)
      el.setAttribute('lengthAdjust','spacingAndGlyphs')
    }
    return el
  }
  const cap=cols[3]+'（右轴）'
  line(svg,right-143,10,right-117,10,red,2.3)
  dot(svg,right-130,10,3.6,paper,red)
  fit(txt(svg,right-110,15,cap,'start',red,13,true),140)
  fit(txt(svg,left,15,'合计'+(unit?'（'+unit+'）':'')+' · 左轴','start',ink,13,true),230)
  for(const v of amount.ticks){
    const y=amount.y(v)
    line(svg,left,y,right,y,grid,v?1:1.5)
    fit(txt(svg,left-10,y+5,fmt(v)+unit,'end'),left-16)
  }
  if(valid.length) for(const v of growth.ticks)
    fit(txt(svg,right+10,growth.y(v)+5,fmt(v)+'%','start',red,13),w-right-15)

  const table=base+36, pitch=32
  rect(svg,0,table+3*pitch,w,pitch,grid).setAttribute('opacity',.25)
  cols.forEach((s,j)=>{
    const y=table+j*pitch
    line(svg,0,y,w,y,grid,1,'3 3')
    if(j<3) dot(svg,11,y+16,4.2,colors[j],colors[j])
    fit(txt(svg,j<3?24:5,y+21,j<3?s:'合计 / '+s,'start',ink,14,true),j<3?left-31:left-12)
  })
  const selected=rect(svg,0,top,step,h-top,ink,'none',0)
  selected.setAttribute('opacity',0)
  rows.forEach(({v},i)=>{
    let total=0
    for(let j=0;j<3;j++){
      const bottom=amount.y(total)
      total+=v[j]
      if(!v[j]) continue
      const y=amount.y(total)
      const r=rect(svg,x(i)-24,y,48,bottom-y,colors[j],colors[j],Math.min(3,(bottom-y)/2))
      r.setAttribute('fill-opacity',.25)
    }
  })
  // A missing comparison has no point, and breaks the line instead of implying a zero growth rate.
  let d=''
  rates.forEach((r,i)=>{
    if(r!=null)d+=(rates[i-1]==null?'M':'L')+x(i)+' '+growth.y(r)
  })
  if(d)path(svg,d,red,'none',2.1)
  rows.forEach(({label,v},i)=>{
    const u=x(i),sum=totals[i],rate=rates[i]
    const msg=v.slice(0,3).map((a,j)=>cols[j]+' '+fmt(a)+unit).join(' / ')
    const g=point(`${label} · ${msg} / 合计 ${fmt(sum)}${unit} / ${cols[3]} ${pct(rate)}`,()=>{
      selected.setAttribute('x',u-step/2)
      selected.setAttribute('opacity',.05)
    })
    const labelAt=(y,s,c)=> {
      const t=fit(txt(g,u,y,s,'middle',c,13,true),step-12)
      t.setAttribute('stroke',paper)
      t.setAttribute('stroke-width',3)
      t.setAttribute('paint-order','stroke')
    }
    const totalY=amount.y(sum)-7
    const rY=rate!=null?growth.y(rate):null
    // Keep the displayed total clear of the point and its percentage.
    const near=rY!=null && Math.abs(totalY-rY)<30
    const below=near && rY<base-25
    labelAt(near?Math.min(totalY,rY-(below?10:28)):totalY,fmt(sum),ink)
    if(rate!=null) {
      dot(g,u,rY,4,paper,red)
      labelAt(rY+(below?19:-9),pct(rate),red)
    }
    fit(txt(g,u,base+23,label,'middle',ink,14,true),step-10)
    for(let j=0;j<3;j++)fit(txt(g,u,table+j*pitch+21,fmt(v[j]),'middle',ink),step-10)
    const summary=txt(g,u,table+3*pitch+21,fmt(sum)+'  ','middle',ink,14,true)
    svgEl('tspan',{fill:red,dx:4},summary).textContent=pct(rate)
    fit(summary,step-9)
    rect(g,u-step/2,top,step,h-top,'transparent')
  })
}

function drawLoadcurve(chart) {
  const {svg,w,h,rows,meta,cols,ink,sub,grid,paper,colors,pattern,fmt,point,txt,line,rect,path,dot}=chart
  const x0=80,x1=w-70,top=59,base=h-33,[blue,green,amber,red]=colors
  const q=rows.map(r=>Number(r.label)), min=q[0],max=q[q.length-1]
  const x=v=>x0+(v-min)/(max-min)*(x1-x0)
  const {sla,zones}=meta
  const latency=engineeringScale([...rows.map(r=>r.v[1]),sla??0],top,base)
  const error=engineeringScale(rows.map(r=>r.v[2]),top,base)
  const caption=(at,s,color,dash,space=104)=>{
    line(svg,at,12,at+23,12,color,2,dash)
    if(!dash)dot(svg,at+11,12,3.3,paper,color)
    txt(svg,at+30,17,s,'start',color,Math.min(13,space/estimateTextWidth(s,1)),true)
  }
  caption(x0,cols[1],blue)
  caption(x0+144,cols[0],green)
  caption(x0+288,cols[2]+'（右轴）',red,'4 4',204)
  if(sla!=null)caption(x0+530,'SLA · P99 ≤ '+fmt(sla)+' ms',green,'7 4',210)
  if(zones?.length===1){
    const px=x(zones[0])
    line(svg,px,top-7,px,base,sub,1.4,'4 4')
    txt(svg,Math.min(x1-70,Math.max(x0+70,px)),top-15,'参考 '+fmt(zones[0])+' QPS','middle',sub,13,true)
  } else if(zones){
    const bounds=[min,...zones,max].map(x)
    ;['健康区','预警区','过载区'].forEach((s,j)=>{
      const start=bounds[j],width=bounds[j+1]-start, color=[green,amber,red][j]
      if(!width)return
      rect(svg,start,top-29,width,base-top+29,j===2?pattern(3):color,'none',0)
        .setAttribute('opacity',j===2?.15:.07)
      if(width>50)txt(svg,start+width/2,top-10,s,'middle',color,13,true)
      if(j && start>x0)line(svg,start,top-29,start,base,color,1.2,'3 4')
    })
  }
  for(const v of latency.ticks){
    const y=latency.y(v)
    line(svg,x0,y,x1,y,grid)
    txt(svg,x0-9,y+5,fmt(v)+'ms','end',sub,13)
  }
  for(const v of error.ticks)txt(svg,x1+9,error.y(v)+5,fmt(v)+'%','start',red,13)
  if(sla!=null)line(svg,x0,latency.y(sla),x1,latency.y(sla),green,1.5,'7 4')
  const curves=[green,blue,red],y=(j,v)=>j===2?error.y(v):latency.y(v)
  curves.forEach((c,j)=>{
    const d=rows.map(({v},i)=>(i?'L':'M')+x(q[i])+' '+y(j,v[j])).join('')
    path(svg,d,c,'none',j===1?2.6:1.9,j===2?'4 4':undefined)
  })
  txt(svg,8,base+23,'QPS','start',ink,13,true)
  const marker=line(svg,x0,top,x0,base,ink,1.2,'3 3')
  marker.setAttribute('opacity',0)
  let last=-Infinity
  const half=i=>q[i].toString().length*4.5+5
  rows.forEach(({label,v},i)=>{
    const px=x(q[i]), row=`${label} QPS · ${cols[0]} ${fmt(v[0])} ms / ${cols[1]} ${fmt(v[1])} ms / ${cols[2]} ${fmt(v[2])}%`
    const g=point(row+(sla!=null && v[1]>sla?' · 超出 SLA':''),()=>{
      marker.setAttribute('transform','translate('+(px-x0)+' 0)')
      marker.setAttribute('opacity',.5)
    })
    // Keep the two endpoints and thin only the text, never the actual load steps.
    if(i===q.length-1 || (px-half(i)>last && px+half(i)<x1-half(q.length-1))){
      txt(g,px,base+23,q[i],'middle',ink,13)
      last=px+half(i)
    }
    for(const j of [0,1])dot(g,px,y(j,v[j]),j?3.8:3.1,paper,curves[j])
    const l=i?(px+x(q[i-1]))/2:x0-7,r=i+1<q.length?(px+x(q[i+1]))/2:x1+7
    rect(g,l,top-5,r-l,base-top+12,'transparent')
  })
}

function drawTrace(chart) {
  const {svg,w,h,rows,meta,ink,sub,grid,colors,pattern,fmt,point,txt,line,rect,dot}=chart
  const unit=meta.unit||'ms', left=303, right=w-76
  const end=Math.max(...rows.map(({v})=>v[1]+v[2]))
  const base=10**Math.floor(Math.log10((end||1)/5))
  const step=[1,2,2.5,5,10].map(n=>n*base).find(n=>n*5>=end)
  const ticks=Math.ceil(end/step)||1, x=t=>left+(right-left)*t/(ticks*step)
  const mono=(...args)=>txt(...args).setAttribute('style','font-family:ui-monospace,monospace')
  for (let i=0;i<=ticks;i++) {
    const t=i*step
    line(svg,x(t),34,x(t),h-21,grid,i?1:1.5)
    mono(svg,x(t),21,fmt(t)+unit,'middle',sub,13)
  }
  const slow=s=>/^(SLOW|ERROR|FAIL|TIMEOUT|5\d\d|慢|异常|超时)$/i.test(s)
  const selected=Math.max(0,rows.findIndex(row=>slow(row.status)))
  const highlight=rect(svg,0,34+selected*34,w,34,ink,'none',0)
  highlight.setAttribute('opacity',.045)
  const parents=[]
  rows.forEach(({label,v:[depth,start,duration],status},i)=>{
    const y=51+i*34, node=11+Math.min(depth,8)*15
    const warning=/^(RETRY|MISS|WARN|重试|未命中)$/i.test(status)
    const color=slow(status)?3:warning?2:/^(RPC|HTTP|2\d\d)$/i.test(status)||!depth?0:1
    const tone=colors[color], share=end?(duration/end*100).toFixed(1):'0.0'
    const info=label+' ['+status+'] · 起点 '+fmt(start)+unit+' → 结束 '+fmt(start+duration)+unit+
      ' · 耗时 '+fmt(duration)+unit+'（占总链路 '+share+'%）'
    const g=point(info,()=>highlight.setAttribute('y',y-17))
    rect(g,0,y-17,w,34,'transparent')
    line(g,0,y+17,w,y+17,grid).setAttribute('opacity',.55)
    if (depth && parents[depth-1]!=null) {
      line(g,node-10,parents[depth-1]+7,node-10,y,grid,1.3)
      line(g,node-10,y,node,y,grid,1.3)
    }
    parents[depth]=y
    dot(g,node,y,3.6,tone,tone)
    let len=Math.min(26,label.length)
    while (len>1 && estimateTextWidth(label.slice(0,len),14)>220-node) len--
    mono(g,node+10,y+5,label.length>len?label.slice(0,len-1)+'…':label,'start',slow(status)?tone:ink,14,true)
    const badge=slow(status)||warning?tone:sub
    rect(g,left-64,y-10,54,20,badge,'none',5).setAttribute('opacity',.12)
    mono(g,left-37,y+4,status,'middle',badge,Math.min(12,48/estimateTextWidth(status,1)),true)
    const startX=x(start), stopX=x(start+duration), width=Math.max(1,stopX-startX)
    const span=rect(g,startX,y-9,width,18,slow(status)?pattern(color):tone,tone)
    span.setAttribute('fill-opacity',slow(status) ? .55 : .17)
    span.setAttribute('stroke-width',slow(status)?1.8:1.3)
    const elapsed=fmt(duration)+unit
    mono(g,stopX+6,y+5,elapsed,'start',slow(status)?tone:ink,Math.min(13,68/estimateTextWidth(elapsed,1)),true)
    if (i===selected) g.onfocus()
  })
}

function drawPostmortem(chart) {
  const {svg,w,h,rows,meta,cols,ink,sub,grid,paper,colors,fmt,point,txt,line,rect,dot,path}=chart
  const left=122,right=w-116,bottom=h-35,first=rows[0].time,last=rows[rows.length-1].time
  const x=t=>left+(t-first)/(last-first)*(right-left)
  const value=(row,j)=>fmt(row.v[j])+meta.units[j]
  // Pack nearby events onto separate lines without shifting their actual timestamps.
  const occupied=[]
  const events=(meta.events||[]).map(({time,label},i)=>{
    const clock=String(Math.floor(time/60)).padStart(2,'0')+':'+String(time%60).padStart(2,'0')
    const text='①②③④⑤⑥'[i]+' '+clock+' '+(label.length>14?label.slice(0,13)+'…':label)
    const half=estimateTextWidth(text,13)/2+9, cx=Math.max(half,Math.min(right+4-half,x(time)))
    let lane=0
    while (occupied[lane]>cx-half) lane++
    occupied[lane]=cx+half
    const tone=/恢复|recover/i.test(label)?1:/回滚|rollback/i.test(label)?0:/告警|alert/i.test(label)?3:/发布|deploy/i.test(label)?2:4
    return {text,label,half,cx,lane,time,color:colors[tone]}
  })
  const top=18+occupied.length*22, step=(bottom-top+12)/4
  if (meta.window) {
    const [a,b]=meta.window.map(x)
    rect(svg,a,top,b-a,bottom-top,colors[3],'none',0).setAttribute('opacity',.085)
  }
  const tracks=cols.map((name,j)=>{
    const color=colors[[0,2,3,1][j]], y=top+j*step, base=y+step-17
    const peak=Math.max(...rows.map(r=>r.v[j]))||1
    const py=r=>base-(step-28)*(r.v[j]/peak)
    const d='M'+rows.map(r=>x(r.time)+' '+py(r)).join('L')
    rect(svg,left,y,right-left,step-12,'none',grid,6)
    txt(svg,left-12,y+step/2-1,name,'end',ink,Math.min(14,(left-16)/estimateTextWidth(name,1)),true)
    path(svg,d+'V'+base+'H'+left+'Z','none',color).setAttribute('opacity',.13)
    path(svg,d,color,'none',2.2)
    return {py,color,read:txt(svg,right+11,y+step/2-1,'','start',color,14,true)}
  })
  for (const {time,lane,color} of events)
    line(svg,x(time),top-6-lane*22,x(time),bottom,color,1.4,'4 4').setAttribute('opacity',.77)
  for (const {text,label,cx,lane,half,color} of events) {
    const y=top-13-lane*22
    rect(svg,cx-half,y-14,2*half,18,paper)
    const caption=txt(svg,cx,y,text,'middle',color,13,true)
    if (label.length>14) svgEl('title',{},caption).textContent=label
  }
  const cursor=line(svg,0,top,0,bottom,ink,1.4)
  for (const track of tracks) track.dot=dot(svg,0,0,4,paper,track.color)
  const timeLabel=txt(svg,right+11,top-12,'','start',ink,13,true)
  function select(row) {
    cursor.setAttribute('transform','translate('+x(row.time)+' 0)')
    timeLabel.textContent=row.label
    tracks.forEach(({py,read,dot},j)=>{
      read.textContent=value(row,j)
      read.setAttribute('font-size',Math.min(14,101/estimateTextWidth(read.textContent,1)))
      dot.setAttribute('cx',x(row.time))
      dot.setAttribute('cy',py(row))
    })
  }
  const peak=rows.reduce((a,b)=>a.v[2]>=b.v[2]?a:b)
  let prev=-Infinity
  rows.forEach((row,i)=>{
    const cx=x(row.time)
    const a=i?(cx+x(rows[i-1].time))/2:left
    const b=i+1<rows.length?(cx+x(rows[i+1].time))/2:right
    const msg=row.label+' · '+cols.map((s,j)=>s+' '+value(row,j)).join(' · ')
    const g=point(msg,()=>select(row))
    rect(g,a,top,b-a,bottom-top,'transparent')
    if (row===peak) g.onfocus()
    if (row.time===last || (cx-prev>=56 && right-cx>=56)) {
      txt(g,cx,bottom+23,row.label,'middle',sub,13)
      prev=cx
    }
  })
}
