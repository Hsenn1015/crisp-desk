// One offline reply. Keep offsets in the original Markdown even after multiline edits.
function t3Editor(markdown, read, host, preferences={}, configure) {
  // The offline inbox reuses one article. Keep only source edits, never DOM nodes, per letter.
  const blocks=[], {history,edits}=host?.state || {history:[],edits:{}}
  const crlf=host?markdown.includes('\r\n'):el('source').dataset.eol==='crlf'
  const originalLines=markdown.replace(/\r\n?/g,'\n').split('\n')
  const framed=window.self!==window.top
  const tools=document.createElement('nav')
  tools.className='t3-tools'
  tools.setAttribute('aria-label','回复工具')
  const btn=(parent,label,fn,cls='')=>{
    const button=parent.createEl('button',{text:label,cls,attr:{type:'button'}})
    button.onclick=fn
    return button
  }
  const status=tools.createSpan({cls:'t3-status',attr:{role:'status'}})
  const styleButton=btn(tools,'样式',()=>showStyle(panel.hidden),'t3-style')
  const panel=document.createElement('section')
  panel.id='t3-reading'
  panel.setAttribute('aria-label','阅读样式')
  styleButton.setAttribute('aria-controls',panel.id)
  function showStyle(open) {
    panel.hidden=!open
    styleButton.setAttribute('aria-expanded',String(open))
  }
  showStyle(false)
  panel.onkeydown=e=>{
    if (!configure && e.key==='Escape') {showStyle(false);styleButton.focus()}
  }

  // Reading preferences belong to this view, never to the editable Markdown.
  function readingControls() {
    const key='crisp-t3-reading-v1'
    const factory={text:14,card:14,leading:1.7,report:true}
    const defaults=configure?factory:{...factory,...preferences}
    const sliders={}, values={...factory,...preferences}
    function slider(name,label,min,max,step,unit) {
      const row=panel.createEl('label')
      row.createSpan({text:label})
      const input=row.createEl('input',{attr:{type:'range',min,max,step,'aria-label':label}})
      const value=row.createEl('output')
      sliders[name]=n=>{
        input.value=Number.isFinite(n) && n>=min && n<=max?n:defaults[name]
        values[name]=input.valueAsNumber
        value.textContent=input.value+unit
        read.style.setProperty('--t3-'+name,value.textContent)
      }
      input.oninput=()=>{sliders[name](input.valueAsNumber);saveStyle()}
    }
    function apply(prefs) {
      for (const name in sliders) sliders[name](prefs?.[name])
    }
    function saveStyle() {
      if (configure) panel.dispatchEvent(new Event('changeStyle'))
      else if (!framed) try {
        const {text,card,leading}=values
        localStorage.setItem(key,JSON.stringify({text,card,leading}))
      } catch {}
    }
    slider('text','正文字号',14,24,1,'px')
    if (blocks.length || configure) slider('card','卡片字号',14,24,1,'px')
    slider('leading','行距',1.4,2.2,.1,'')
    const actions=panel.createDiv({cls:'t3-row'})
    let report
    function setReport(on) {
      values.report=on
      read.classList.toggle('cs-report',on)
      report.setAttribute('aria-pressed',String(on))
    }
    if (read.classList.contains('cs-report')) {
      report=btn(actions,'报告排版',()=>{setReport(!values.report);if (configure) saveStyle()})
      setReport(values.report)
    }
    btn(actions,'大字',()=>{apply({text:20,card:19,leading:1.8});saveStyle()})
    btn(actions,'恢复默认',()=>{
      if (report) setReport(defaults.report)
      apply(defaults)
      if (configure) saveStyle()
      else if (!framed) try { localStorage.removeItem(key) } catch {}
    })
    let stored
    if (!framed && !configure) try { stored=JSON.parse(localStorage.getItem(key)) } catch {}
    if (!sliders.card && stored?.card>=14 && stored.card<=24) values.card=stored.card
    apply(stored || values)
    if (configure) configure(panel,values)
  }
  if (configure) {
    renderMessage(markdown,read)
    read.before(panel)
    showStyle(true)
    readingControls()
    return
  }
  const undo=btn(tools,'撤销',()=>{
    const prev=history.pop()
    if (prev && !commit(blocks.find(b=>b.from===prev.from),prev.source,false)) history.push(prev)
  })
  const mode=btn(tools,'编辑',()=>{
    const on=read.classList.toggle('t3-editing')
    mode.setAttribute('aria-pressed',String(on))
    mode.textContent=on?'完成':'编辑'
  })
  mode.setAttribute('aria-pressed','false')
  const focus=btn(tools,'全屏',async()=>{
    if (document.fullscreenElement) return document.exitFullscreen()
    if (!document.body.classList.contains('t3-focus') && document.fullscreenEnabled) {
      try { await document.documentElement.requestFullscreen(); return } catch {}
    }
    const on=document.body.classList.toggle('t3-focus')
    focus.textContent=on?'退出专注':'全屏'
    focus.title=on?'宿主未开启全屏，已在当前页面放大阅读':''
  })
  const syncFocus=()=>focus.textContent=document.fullscreenElement?'退出全屏':document.body.classList.contains('t3-focus')?'退出专注':'全屏'
  const save=host?.download || btn(tools,framed?'复制 Markdown':'保存 Markdown',exportMarkdown)
  let editing=null
  function refresh() {
    undo.disabled=!history.length || !!editing
    mode.disabled=save.disabled=!!editing
    const n=blocks.filter(b=>b.source!==b.original).length
    status.textContent=n?'已调整 '+n+' 处':''
  }

  function currentMarkdown() {
    const lines=originalLines.slice()
    for (const b of blocks.slice().reverse()) {
      if (b.source!==b.original) lines.splice(b.from+1,b.original.split('\n').length,b.source)
    }
    const text=lines.join('\n')
    return crlf?text.replace(/\n/g,'\r\n'):text
  }
  function exportMarkdown() {
    const text=currentMarkdown()
    if (!framed) {
      const link=document.createElement('a')
      link.download=(read.querySelector('h1')?.textContent.trim()||'Crisp Sketch')
        .replace(/[\\/:*?"<>|\x00-\x1f]/g,'-').slice(0,60)+'-编辑版.md'
      link.href=URL.createObjectURL(new Blob([text],{type:'text/markdown;charset=utf-8'}))
      link.click()
      setTimeout(()=>URL.revokeObjectURL(link.href),30000)
      return
    }
    // The T3 chat frame allows scripts, but not downloads or direct file writes.
    let panel=el('t3-copy')
    if (!panel) {
      panel=document.createElement('section')
      panel.id='t3-copy'
      panel.className='t3-panel'
      tools.after(panel)
      const row=panel.createDiv({cls:'t3-row'})
      row.createSpan({text:'Markdown 副本'})
      btn(row,'重新复制',exportMarkdown)
      btn(row,'关闭',()=>{panel.remove(); save.focus()})
      panel.createEl('textarea',{attr:{readonly:'','aria-label':'当前 Markdown',rows:5}})
      panel.createDiv({cls:'t3-hint',attr:{role:'status'}})
    }
    const area=panel.querySelector('textarea')
    area.value=text
    area.focus()
    area.select()
    let copied=false
    try { copied=document.execCommand('copy') } catch {}
    panel.lastElementChild.textContent=(copied?'已复制。':'已选中全文，请用 ⌘C、Ctrl+C 或长按复制。')+
      '粘贴给 Agent，要求另存为 .md 文件。'
  }

  function serialize(name,style,body) {
    const options=Object.entries(style).map(([k,v])=>k+'='+v)
    return (options.length?(name==='mermaid'?'%% ':'')+'@style: '+options.join(', ')+'\n':'')+body
  }
  function makeBox(block,source) {
    const {name,from}=block
    const fence=originalLines[from].trimStart().match(/^`+|^~+/)[0]
    if (!source.trim() || new RegExp('^\\s*'+fence[0]+'{'+fence.length+',}\\s*$','m').test(source)) return
    const tmp=document.createElement('div')
    try {
      // onBlock also connects line edits for nested rows and canvas cards.
      renderMessage(fence+name+'\n'+source+'\n'+fence,tmp,{onBlock(){}})
    } catch { return }
    const box=tmp.firstElementChild
    if (tmp.childElementCount===1 && box?.dataset.kind===name) return box
  }

  function commit(block,source,remember=true) {
    if (source===block.source) return true
    const next=makeBox(block,source)
    if (!next) return false
    const box=block.box
    if (remember) {
      history.push({from:block.from,source:block.source})
      if (history.length>50) history.shift()
    }
    const sizeOnly=componentStyle(block.source).body===componentStyle(source).body
    block.source=source
    if (host) {
      if (source===block.original) delete edits[block.from]
      else edits[block.from]=source
      host.state.display=Object.keys(edits).length?currentMarkdown():markdown
    }
    if (sizeOnly) {
      // Retain timers, scroll positions and the currently visible side of a card.
      box.className=next.className
      box.style.cssText=next.style.cssText
      box.onscroll()
    } else {
      const index=Array.from(box.querySelectorAll('button,input')).indexOf(document.activeElement)
      const top=box.scrollTop
      const left=box.querySelector('.cs-gt-scroll')?.scrollLeft
      wire(next,block)
      box.replaceWith(next)
      next.scrollTop=top
      if (left) next.querySelector('.cs-gt-scroll')?.scrollTo(left,0)
      if (index>=0) next.querySelectorAll('button,input')[index]?.focus({preventScroll:true})
    }
    el('t3-copy')?.remove()
    refresh()
    return true
  }

  function wire(box,block) {
    block.box=box
    box.dataset.block=block.from
    box.commitLine=(index,change)=>{
      const lines=block.source.split('\n'), at=componentLine(block.source,index)
      lines[at]=change(lines[at])
      return commit(block,lines.join('\n'))
    }
    const pencil=btn(box,'',()=>editor(block),'cs-card-bar t3-pencil')
    pencil.title='编辑内容与外观'
    pencil.setAttribute('aria-label','编辑组件 '+block.name)
    pencil.innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="m4 16 12-12a2.83 2.83 0 0 1 4 4L8 20l-5 1zM14 6l4 4"/></svg>'
    for (const [axis,title] of [['w','宽度'],['h','高度'],['wh','宽高']]) {
      const grip=box.createDiv({cls:'cs-resize-handle',attr:{'data-resize':axis,title:'拖动调整'+title}})
      grip.onpointerdown=e=>resize(e,block,axis)
    }
    box.onscroll=()=>box.style.setProperty('--t3-scroll',box.scrollTop+'px')
    for (const amount of box.querySelectorAll('.trip-cost .trip-amount')) {
      if (!amount.cost) continue
      const {index,value,currency}=amount.cost
      const name=amount.parentElement.querySelector('.trip-entry').textContent+'金额 · '+currency
      amount.tabIndex=0
      amount.title='修改'+name
      amount.setAttribute('role','button')
      amount.setAttribute('aria-label',name+' '+value)
      amount.onkeydown=e=>{
        if (e.target===amount && ['Enter',' '].includes(e.key)) { e.preventDefault(); amount.click() }
      }
      amount.onclick=()=>{
        if (amount.querySelector('input')) return
        const old=Array.from(amount.childNodes)
        amount.replaceChildren()
        const input=amount.createEl('input',{cls:'t3-cost',attr:{'aria-label':name,inputmode:'decimal'}})
        input.value=value
        input.focus()
        input.select()
        function finish(cancel) {
          input.onblur=null
          const v=input.value.trim()
          amount.replaceChildren(...old)
          if (cancel || v===value) return
          const widget=amount.closest('.widget')
          if (!/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(v) ||
              widget.commitLine(index,line=>line.replace(/[\d,.]+(?=\s*(?:[a-z]{3})?\s*$)/i,v))===false)
            status.textContent='金额无效，请输入非负数，最多两位小数'
        }
        input.onblur=()=>finish(false)
        input.onkeydown=e=>{
          if (['Enter','Escape'].includes(e.key)) { e.preventDefault(); e.stopPropagation(); finish(e.key==='Escape') }
        }
      }
    }
  }

  function resize(e,block,axis) {
    if (!e.isPrimary || e.button!==0 || editing) return
    e.preventDefault()
    const box=block.box, grip=e.currentTarget, id=e.pointerId
    const {className,style:{cssText}}=box
    const start=box.getBoundingClientRect(), zoom=Number(box.style.zoom)||1
    const centered=box.classList.contains('cs-st-center')
    let dims={}
    function restore() {
      box.className=className
      box.style.cssText=cssText
      delete box.dataset.size
    }
    function move(p) {
      if (p.pointerId!==id) return
      restore()
      dims={}
      const dx=p.clientX-e.clientX, dy=p.clientY-e.clientY
      if (axis.includes('w') && Math.abs(dx)>3)
        dims.w=Math.min(1600,Math.max(160,Math.round((start.width+dx*(centered?2:1))/zoom)))
      if (axis.includes('h') && Math.abs(dy)>3)
        dims.h=Math.min(2400,Math.max(64,Math.round((start.height+dy)/zoom)))
      applyComponentStyle(box,dims)
      if (dims.w) dims.w=Math.max(160,box.offsetWidth)
      box.classList.add('t3-resizing')
      box.dataset.size=box.offsetWidth+' × '+box.offsetHeight
    }
    function finish(apply) {
      grip.onpointermove=grip.onpointerup=grip.onpointercancel=grip.onlostpointercapture=null
      window.removeEventListener('keydown',escape,true)
      window.removeEventListener('blur',cancel)
      if (grip.hasPointerCapture(id)) grip.releasePointerCapture(id)
      restore()
      if (!apply || !Object.keys(dims).length) return
      const {style,body}=componentStyle(block.source)
      if (dims.w) delete style.width
      commit(block,serialize(block.name,{...style,...dims},body))
    }
    const cancel=()=>finish(false)
    const escape=k=>{if (k.key==='Escape') { k.preventDefault(); cancel() }}
    grip.onpointermove=move
    grip.onpointerup=p=>{if (p.pointerId===id) finish(true)}
    grip.onpointercancel=grip.onlostpointercapture=cancel
    window.addEventListener('keydown',escape,true)
    window.addEventListener('blur',cancel)
    grip.setPointerCapture(id)
  }

  function editor(block) {
    if (editing) { editing.scrollIntoView({block:'nearest'}); return }
    el('t3-copy')?.remove()
    const box=block.box, panel=document.createElement('section')
    const days=box.closest('.day-view')?.querySelector('.day-switch')
    if (days) days.inert=true
    panel.className='t3-panel t3-editor'
    editing=panel
    box.before(panel)
    box.hidden=true
    read.classList.add('t3-busy')
    refresh()
    const head=panel.createDiv({cls:'t3-row'})
    head.createSpan({text:block.name})
    btn(head,'还原原文',()=>load(block.original))
    function close() {
      box.hidden=false
      if (days) days.inert=false
      editing=null
      panel.remove()
      read.classList.remove('t3-busy')
      refresh()
      block.box.querySelector('.t3-pencil').focus({preventScroll:true})
    }
    btn(head,'取消',close)
    const apply=btn(head,'应用',()=>{
      if (!apply.disabled && commit(block,value())) close()
    },'t3-primary')
    const tabs=panel.createDiv({cls:'t3-row t3-tabs'})
    const layout=panel.createDiv({cls:'t3-layout'})
    const inputs=layout.createDiv({cls:'t3-inputs'})
    const fields=inputs.createDiv({cls:'t3-fields'})
    const options=inputs.createDiv({cls:'t3-options'})
    const raw=inputs.createEl('textarea',{attr:{'aria-label':'组件源码',spellcheck:'false',rows:9}})
    const preview=layout.createDiv({cls:'t3-preview'})
    preview.inert=true
    const error=panel.createDiv({cls:'t3-error',attr:{role:'alert'}})
    const views=[fields,options,raw]
    const buttons=['内容','外观','源码'].map((label,i)=>btn(tabs,label,()=>show(i)))
    const controls={}
    for (const [key,title,min,max] of [['w','宽度 px',160,1600],['h','高度 px',64,2400],['scale','缩放 %',45,200]]) {
      const label=options.createEl('label',{text:title})
      controls[key]=label.createEl('input',{attr:{type:'number',placeholder:key==='scale'?'100':'自动',min,max}})
    }
    for (const [key,title,choices] of [
      ['align','对齐',{left:'靠左',center:'居中'}],
      ['borderstyle','边框',{none:'无边框',solid:'实线',dashed:'虚线',dotted:'点线'}],
      ['radius','圆角',{sharp:'小',sm:'中',lg:'大'}]
    ]) {
      const label=options.createEl('label',{text:title})
      const select=controls[key]=label.createEl('select')
      for (const [k,v] of Object.entries({'':'默认',...choices})) select.createEl('option',{text:v,attr:{value:k}})
    }
    let source,parsed
    function value() {
      if (raw.value===parsed.body && !options.dataset.changed) return source
      const style={...parsed.style}
      for (const [k,input] of Object.entries(controls)) {
        if (!input.dataset.changed) continue
        if (k==='w') delete style.width
        if (k==='borderstyle' && !input.value) delete style.borderwidth
        if (!input.value) delete style[k]
        else style[k]=k==='scale'?Number(input.value)/100:input.value
      }
      return serialize(block.name,style,raw.value)
    }
    function paint() {
      const valid=Object.values(controls).every(input=>input.validity.valid)
      const next=valid && makeBox(block,value())
      apply.disabled=!next
      error.textContent=next?'':valid?componentHint(block.name,raw.value):'宽度 160–1600，高度 64–2400，缩放 45–200%。'
      preview.replaceChildren()
      if (next) preview.append(next)
    }
    function form() {
      fields.replaceChildren()
      buttons[0].hidden=!t3Fields(fields,block.name,raw.value,body=>{ raw.value=body; paint() })
    }
    raw.oninput=()=>{form();paint()}
    options.oninput=e=>{options.dataset.changed=e.target.dataset.changed='1';paint()}
    function show(i) {
      views.forEach((view,j)=>{
        view.hidden=i!==j
        buttons[j].setAttribute('aria-pressed',String(i===j))
      })
      inputs.scrollTop=0
    }
    function load(text) {
      source=text
      parsed=componentStyle(text)
      raw.value=parsed.body
      delete options.dataset.changed
      for (const [k,input] of Object.entries(controls)) {
        const v=parsed.style[k]
        input.value=v && k==='scale'?Math.round(100*Number(v)):v||''
        delete input.dataset.changed
      }
      form()
      show(buttons[0].hidden?2:0)
      paint()
    }
    load(block.source)
    panel.onkeydown=e=>{
      if (e.isComposing) return
      if (e.key==='Escape') {e.preventDefault();close()}
      if ((e.ctrlKey||e.metaKey) && e.key==='Enter') {e.preventDefault();apply.click()}
    }
    buttons[buttons[0].hidden?2:0].focus({preventScroll:true})
  }

  renderMessage(markdown,read,{edits,onBlock(box,block){
    if (box.querySelector('.cs-live-static')) return
    blocks.push(block)
    wire(box,block)
  }})
  if (!blocks.length) tools.replaceChildren(status,styleButton)
  if (host) {
    host.toolbar.append(tools)
    host.toolbar.after(panel)
  } else read.before(tools,panel)
  readingControls()
  if (blocks.length) {
    document.addEventListener('fullscreenchange',syncFocus)
    syncFocus()
    refresh()
  }
  return ()=>document.removeEventListener('fullscreenchange',syncFocus)
}
