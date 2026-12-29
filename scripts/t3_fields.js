// Edit only the captured spans. Keep delimiters, comments, colors and empty lines intact.
function t3Fields(root,name,source,change) {
  const lines=source.split('\n')
  if (!name.startsWith('sketch-') || source.length>8000 || lines.length>100) return false
  const labels={
    zones:'参考值或分区 QPS',sla:'P99 上限 (ms)',window:'影响时段',mode:'输入模式',
    title:'标题',subtitle:'副标题',sub:'副标题',body:'正文',text:'文字',desc:'描述',quote:'摘录',author:'作者',
    color:'颜色',style:'样式',type:'类型',tag:'标签',badge:'徽章',status:'状态',meta:'信息',open:'默认展开',
    unit:'单位',suffix:'单位',prefix:'前缀',cols:'列数',series:'系列',max:'上限',data:'数据',labels:'标签',
    budget:'预算',base:'主币种',rates:'汇率',code:'车次或航班',price:'价格',address:'地址',duration:'时长',
    date:'日期',time:'时间',no:'编号',stamp:'印章',cover:'封面',ep:'期号',side:'唱片面',center:'中心',
    front:'正面',back:'背面','front-label':'正面标签','back-label':'背面标签',to:'收件人',from:'发件人',
    'left-title':'左标题',left:'左侧正文','right-title':'右标题',right:'右侧正文',minutes:'分钟',rounds:'轮次'
  }
  const hotel=/^\s*(?:type|类型|style|风格)\s*[:：]\s*hotel\s*$/im.test(source)
  const transit={from:hotel?'入住':'出发',to:hotel?'退房':'到达',duration:hotel?'晚数':'时长',
    'from-sub':hotel?'入住详情':'出发详情','to-sub':hotel?'退房详情':'到达详情'}
  function chartColumns(kind) {
    if (isEngineeringChart(kind,source)) {
      const [label,...names]=engineeringCharts[kind].slice(1)
      return {label,names,labels:[],engineering:true}
    }
    const names=dataChartFields(kind)
    if (!names) return
    const values=names.map(()=>'([^,，\\s]+)').join('\\s*[,，]\\s*')
    return {names,labels:[],pattern:new RegExp('^\\s*([^:：]+?)\\s*[:：]\\s*'+values+'\\s*$','d')}
  }
  let kind=name, columns=chartColumns(kind)
  for (const [i,line] of lines.entries()) {
    if (!line.trim() || /^\s*(?:#|\/\/|@|%%)/.test(line)) continue
    const part=name==='sketch-row' && line.trim().match(/^(?:===|\+\+\+)\s*(sketch-[a-z-]+)$/)
    if (part) { kind=part[1]; columns=chartColumns(kind); continue }
    if (/^sketch-(?:html|draft|live|canvas|text|table|x-)/.test(kind)) continue

    function row(match,...titles) {
      if (!match) return
      const event=columns?.engineering && titles[0]==='事件时刻'
      const chart=columns && (titles[0]===(columns.label||'名称') || event)
      const group=root.createDiv({cls:chart?'t3-frow t3-chart-row':'t3-frow'})
      const edits=[]
      titles.forEach((title,j)=>{
        if (!title || !match.indices[j+1]) return
        const [start,end]=match.indices[j+1], value=match[j+1]
        const check=j===0 && (title==='已付' || title==='已带')
        const numeric=chart ? !event && j>0 && !['状态','原始样本'].includes(title) : /^(?:数值|金额|预算)/.test(title)
        const label=group.createEl('label',{cls:check?'t3-fcheck':numeric?'t3-fnum':''})
        const span=label.createSpan({text:title})
        if (chart && j && !event) columns.labels.push([span,j-1])
        const input=label.createEl('input')
        if (check) {
          input.type='checkbox'
          input.checked=value!==' '
        } else {
          input.value=value
          if (numeric) input.inputMode='decimal'
        }
        const edit={start,end,value}
        edits.unshift(edit)
        input.oninput=()=>{
          edit.value=check ? (input.checked ? value.trim() || 'x' : ' ') : input.value
          let result=line
          for (const item of edits) result=result.slice(0,item.start)+item.value+result.slice(item.end)
          lines[i]=result
          change(lines.join('\n'))
        }
      })
      return group
    }

    if (kind==='sketch-timeline' || (kind==='sketch-chat' && line.includes('|'))) {
      const step=line.match(/^\s*(?:[-*+]\s+)?(?:[^|]+\|)?\s*([^|]+?)\s*\|\s*(.*?)\s*$/d)
      const caption=kind==='sketch-timeline' ? '时间' : line.split('|').length>2 ? '发言人' : null
      if (step) row(step,caption,'内容')
      continue
    }
    if (kind==='sketch-mindmap') {
      row(line.match(/^\s*(?:[-*+]\s+)?(.+?)\s*$/d),'节点')
      continue
    }
    if (kind==='sketch-budget' && line.includes('|')) {
      const cost=line.match(/^\s*(?:[-*+]\s*)?(?:\[([ xX])\]\s*)?[^|]*\|(?:[^|]*\|)?\s*([^|]+?)\s*\|\s*([\d,.]+)\s*([a-z]{3})?\s*$/id)
      if (cost) row(cost,'已付','项目',cost[4]?'金额 · '+cost[4]:'金额')
      continue
    }
    if (columns?.engineering && kind==='sketch-boxplot') {
      const sample=sampleFields(line)
      if (sample) { row(sample,columns.label,...columns.names); continue }
    }
    if (columns?.engineering && line.includes('|')) {
      const event=line.match(/^\s*event\s*[:：]\s*([^|]+?)\s*\|\s*([^|]+?)\s*$/id)
      if (event) row(event,'事件时刻','事件名称')
      else {
        const fields=[columns.label,...columns.names]
        const pattern=fields.map(()=>'\\s*([^|]+?)\\s*').join('\\|')
        row(line.match(new RegExp('^'+pattern+'$','d')),...fields)
      }
      continue
    }
    const pair=line.match(/^\s*([^:：|]+?)\s*[:：]\s*(.*?)\s*$/d)
    const key=pair?.[1].toLowerCase()
    if (pair && columns) {
      if (/^(series|系列)$/.test(key)) {
        const table=columns
        function rename(value) {
          const names=value.trim().split(/\s*[,，]\s*/)
          if (names.length!==table.names.length || !names.every(Boolean)) return
          table.names=names
          for (const [span,j] of table.labels) span.textContent=names[j]
        }
        rename(pair[2])
        row(pair,null,'系列').oninput=e=>rename(e.target.value)
        continue
      } else if (!columns.engineering && !/^(title|标题|subtitle|副标题|unit|单位)$/.test(key)) {
        const data=line.match(columns.pattern)
        if (data) { row(data,'名称',...columns.names); continue }
      }
    }
    if (kind==='sketch-packing' && (!pair || /^\s*(?:---|[-*+]?\s*\[)/.test(line))) {
      const group=line.match(/^\s*---+\s*([^|]+?)\s*(?:\||$)/d)
      if (group) row(group,'分组')
      else row(line.match(/^\s*(?:[-*+]\s*)?(?:\[([xX ])\]\s*)?(.*?)\s*$/d),'已带','物品')
      continue
    }
    if (pair && /^sketch-(bar|line|meter|waffle)$/.test(kind) &&
        !/^(title|标题|subtitle|sub|副标题|prefix|前缀|unit|suffix|单位|color|颜色|smooth|平滑|cols|columns|列数|percent|百分比|max|满分)$/.test(key)) {
      const data=line.match(/^\s*([^:：]+?)\s*[:：]\s*([+-]?[\d,.]+)(%?)/d)
      if (data) { row(data,'名称',data[3]?'数值 (%)':'数值'); continue }
    }
    if (pair) {
      const title=kind==='sketch-transit' && Object.hasOwn(transit,key) ? transit[key] :
        Object.hasOwn(labels,key) ? labels[key] : pair[1]
      row(pair,null,title)
    } else if (/^sketch-(badges|stamp|flow)$/.test(kind)) {
      const item=line.match(/^\s*(?:[-*+]\s+)?([^|]+?)\s*(?:\||$)/d)
      if (item) row(item,'文字')
    }
  }
  return !!root.childElementCount
}
