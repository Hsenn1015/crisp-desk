'use strict'

function setupComponents({by,log,api,notify,chat,refresh,quote,canManage}) {
  setupAddons({by,api,notify,canManage})
  const control = key => by('component-'+key)
  const toggle = by('edit-components'), dialog = control('editor')
  const preview = control('preview'), form = control('form'), source = control('source')
  const width = control('width'), height = control('height'), scale = control('scale')
  const align = control('align'), border = control('border'), save = control('save')
  const error = control('error')
  let current, options, widthMode, saving = false, drag
  const blocks=new WeakMap(), writes=new WeakMap()

  function mode(active) {
    log.classList.toggle('edit-mode',active)
    toggle.setAttribute('aria-pressed',active)
    toggle.title = active?'退出组件编辑':'编辑组件'
    toggle.setAttribute('aria-label',toggle.title)
    toggle.querySelector('use').setAttribute('href',active?'#i-check':'#i-pencil-simple')
  }
  toggle.onclick = () => {
    mode(!log.classList.contains('edit-mode'))
    if (log.classList.contains('edit-mode')) notify('拖动边缘调大小，点卡片上的铅笔改内容')
  }
  function update(trashed) {
    toggle.hidden = trashed || !log.querySelector('[data-block]')
    log.classList.toggle('no-edit',trashed)
    if (toggle.hidden) mode(false)
  }

  function render(message,body) {
    message.display = renderMessage(message.body,body,{edits:message.edits,onBlock(box,block){
      blocks.set(box,block)
      box.dataset.block = block.from
      if (block.name==='sketch-draft') {
        box.adjustDraft=(text,id)=>{
          if (log.contains(box) && !log.classList.contains('no-edit')) quote(text,box,id)
        }
      }
      if (block.name==='sketch-live' || block.name.startsWith('sketch-x-')) {
        box.liveAPI=api
        box.progress=(version,data)=>api('/api/progress/'+message.id+'/'+block.from+'?v='+encodeURIComponent(version),data)
        box.notify=notify
        box.quoteLive=text=>{
          if (log.contains(box) && !log.classList.contains('no-edit')) quote(text,box)
        }
      }
      box.commitLine=(index,change)=>commit(box,message,block,raw=>{
        const lines=raw.split('\n'), line=componentLine(raw,index)
        lines[line]=change(lines[line])
        return lines.join('\n')
      })
      const button = box.createEl('button',{cls:'component-edit cs-card-bar',attr:{
        'aria-label':'编辑组件 '+block.name, title:'编辑内容与尺寸', 'aria-haspopup':'dialog'
      }})
      button.innerHTML='<svg aria-hidden="true"><use href="#i-pencil-simple"/></svg>'
      button.onclick=()=>{
        if (log.classList.contains('no-edit')) return
        if (writes.has(message)) return notify('正在保存，请稍后再编辑')
        mode(false)
        current = {...block,chat_id:chat(),message_id:message.id,revision:message.revision || 0}
        control('title').textContent='编辑组件 · '+block.name
        load(block.source)
        dialog.showModal()
        dialog.querySelector('.component-options').scrollTop=0
      }
      for (const [axis,title] of [['w','宽度'],['h','高度'],['wh','宽高']]) {
        const grip=box.createDiv({cls:'cs-resize-handle',attr:{title:'拖动调整'+title,'data-resize':axis}})
        grip.onpointerdown=e=>beginResize(e,box,axis,message,block)
      }
      box.onscroll=()=>box.style.setProperty('--grip-y',box.scrollTop+'px')
    }})
  }

  // A size-only change must not restart a timer or turn a card back over.
  function reconcile(box,next) {
    const block=blocks.get(box), updated=blocks.get(next)
    if (componentStyle(block.source).body===componentStyle(updated.source).body) {
      box.className=next.className
      box.style.cssText=next.style.cssText
      block.source=updated.source
      box.onscroll()
      return
    }
    const left=box.querySelector('.cs-gt-scroll')?.scrollLeft
    const top=box.scrollTop
    const focus=[...box.querySelectorAll('button,input')].indexOf(document.activeElement)
    box.replaceWith(next)
    next.scrollTop=top
    if (left) next.querySelector('.cs-gt-scroll')?.scrollTo(left,0)
    if (focus>=0) next.querySelectorAll('button,input')[focus]?.focus({preventScroll:true})
  }

  function serialize(name,attrs,body) {
    const pairs=Object.entries(attrs).map(([k,v])=>k+'='+v)
    const prefix=name==='mermaid'?'%% ':''
    return (pairs.length?prefix+'@style: '+pairs.join(', ')+'\n':'')+body
  }

  // The NAS revision belongs to the entire reply. Serialize rapid taps across its cards.
  async function commit(box,message,block,change,rollback) {
    if (!log.contains(box) || log.classList.contains('no-edit')) return rollback?.()
    const chat_id=chat(), {from,source,original}=block
    const queue=writes.get(message) || {revision:message.revision,edits:{},tail:Promise.resolve()}
    writes.set(message,queue)
    const job=queue.tail=queue.tail.then(async()=>{
      const previous=queue.edits[from] ?? source
      const text=change(previous)
      if (text===previous) return
      const ack=await api('/api/component',{chat_id,message_id:message.id,block:from,
        revision:queue.revision,source:text===original?null:text})
      queue.revision=ack.revision
      queue.edits[from]=text
    })
    try {
      await job
      if (rollback && chat_id===chat()) notify('尺寸已保存到 NAS')
    } catch(e) {
      if (block.source===source) rollback?.()
      if (chat_id===chat()) notify(e.message)
    } finally {
      if (queue.tail===job) {
        if (chat_id===chat()) await refresh()
        if (queue.tail===job) writes.delete(message)
      }
    }
  }

  function beginResize(e,box,axis,message,block) {
    if (e.button!==0 || !e.isPrimary || log.classList.contains('no-edit')) return
    e.preventDefault()
    const handle=e.currentTarget, id=e.pointerId, rect=box.getBoundingClientRect()
    const {className,style:{cssText}}=box, source=block.source
    const centered=box.classList.contains('cs-st-center')
    const scale=Number(box.style.zoom)||1
    const undo=()=>{box.className=className;box.style.cssText=cssText;box.onscroll()}
    let dims={}
    function move(p) {
      if (p.pointerId!==id) return
      if (block.source!==source) return finish(false)
      const dx=p.clientX-e.clientX, dy=p.clientY-e.clientY
      dims={}
      if (axis.includes('w') && Math.abs(dx)>3)
        dims.w=Math.max(160,Math.min(1600,Math.round((rect.width+dx*(centered?2:1))/scale)))
      if (axis.includes('h') && Math.abs(dy)>3)
        dims.h=Math.max(64,Math.min(2400,Math.round((rect.height+dy)/scale)))
      undo()
      applyComponentStyle(box,dims)
      // The visible chat column, not the distance dragged outside it, limits width.
      if (dims.w>box.offsetWidth) {
        dims.w=Math.max(160,box.offsetWidth)
        if (dims.w===Math.round(rect.width/scale)) {
          delete dims.w
          undo()
        }
        applyComponentStyle(box,dims)
      }
      box.classList.add('resizing')
      box.dataset.size=box.offsetWidth+' × '+box.offsetHeight
    }
    function escape(k) {
      if (k.key==='Escape') { k.preventDefault(); finish(false) }
    }
    function finish(save) {
      window.removeEventListener('keydown',escape,true)
      window.removeEventListener('blur',cancel)
      handle.onpointermove=handle.onpointerup=handle.onpointercancel=handle.onlostpointercapture=null
      if (handle.hasPointerCapture(id)) handle.releasePointerCapture(id)
      box.classList.remove('resizing')
      delete box.dataset.size
      if (block.source!==source) return
      if (!save || !Object.keys(dims).length) return undo()
      commit(box,message,block,raw=>{
        const {style,body}=componentStyle(raw)
        if (dims.w) delete style.width
        return serialize(block.name,{...style,...dims},body)
      },undo)
    }
    const cancel=()=>finish(false)
    handle.onpointermove=move
    handle.onpointerup=p=>{if(p.pointerId===id) finish(true)}
    handle.onpointercancel=handle.onlostpointercapture=cancel
    window.addEventListener('keydown',escape,true)
    window.addEventListener('blur',cancel)
    handle.setPointerCapture(id)
  }

  // Keep the same outer fence and the plugin's style options that aren't edited here.
  function value() {
    const attrs = {...options}
    if (width.value) attrs.w=width.value
    else if (widthMode) attrs.width=widthMode
    if (height.value) attrs.h=height.value
    if (+scale.value!==100) attrs.scale=+scale.value/100
    if (align.value==='center') attrs.align='center'
    if (border.value!=='default') attrs.borderStyle=border.value
    else delete attrs.borderwidth
    return serialize(current.name,attrs,source.value)
  }

  function problem(text) {
    error.textContent=text
    error.hidden=!text
    save.disabled=!!text || saving
  }
  function paint() {
    dialog.querySelector('output').textContent=scale.value+'%'
    control('full').setAttribute('aria-pressed',widthMode==='full')
    width.placeholder=widthMode==='full'?'铺满':'自动'
    if (!width.validity.valid) return problem('宽度可填 160–1600 的整数，留空自动。')
    if (!height.validity.valid) return problem('高度可填 64–2400 的整数，留空自动。')
    const block=value(), fence=String.fromCharCode(96).repeat(3)
    const temp=document.createElement('div')
    try {
      if (!/^\s*(?:`{3,}|~{3,})\s*$/m.test(block) && !componentStyle(source.value).headers.length)
        renderMessage(fence+current.name+'\n'+block+'\n'+fence,temp)
    } catch {}
    const box=temp.firstElementChild
    if (!box?.classList.contains('widget') || temp.childElementCount!==1)
      return problem('无法预览，请检查组件字段和分隔符。源码里只写正文，不加围栏。')
    const handle=box.createDiv({cls:'cs-resize-corner',attr:{title:'拖动调整宽高'}})
    handle.onpointerdown=e=>{
      if(e.button!==0)return
      e.preventDefault()
      const rect=box.getBoundingClientRect()
      drag={x:e.clientX,y:e.clientY,w:rect.width,h:rect.height}
      preview.setPointerCapture(e.pointerId)
    }
    preview.replaceChildren(box)
    problem('')
  }

  preview.onpointermove=e=>{
    if (!drag || !preview.hasPointerCapture(e.pointerId)) return
    const factor=100/+scale.value
    widthMode=''
    width.value=Math.min(1600,Math.max(160,Math.round((drag.w+(e.clientX-drag.x)*(align.value==='center'?2:1))*factor)))
    height.value=Math.min(2400,Math.max(64,Math.round((drag.h+e.clientY-drag.y)*factor)))
    paint()
  }
  preview.onlostpointercapture=()=>{drag=null}
  width.oninput=()=>{widthMode='';paint()}
  for (const input of [height,scale,align,border,source]) input.oninput=paint
  control('auto').onclick=()=>{width.value=height.value=widthMode='';scale.value=100;paint()}
  control('full').onclick=()=>{width.value='';widthMode='full';paint()}

  const labels={title:'标题',subtitle:'副标题',sub:'副标题',status:'状态',body:'正文',desc:'描述',meta:'信息',
    quote:'摘录',side:'唱片面',ep:'期号',cover:'封面',color:'颜色',time:'时间',date:'日期',unit:'单位',
    tag:'标签',no:'编号',stamp:'印章',style:'样式',center:'中心',text:'文字',author:'作者',front:'正面',
    back:'背面',to:'收件人',from:'发件人',cols:'列数',badge:'徽章',type:'类型',max:'上限'}
  function tab(code) {
    source.hidden=!code
    form.hidden=code
    control('fields').setAttribute('aria-pressed',!code)
    control('code').setAttribute('aria-pressed',code)
    if(code)return
    form.replaceChildren()
    const rows=source.value.split('\n')
    const transit=current.name==='sketch-transit'
    const hotel=transit && /^\s*(type|类型|style|风格)\s*[:：]\s*hotel\s*$/im.test(source.value)
    const fields=transit?{...labels,from:hotel?'入住':'出发',to:hotel?'退房':'到达',
      'from-sub':hotel?'入住详情':'出发详情','to-sub':hotel?'退房详情':'到达详情',
      duration:hotel?'晚数':'时长',code:'车次或航班',price:'价格',address:'地址'}:labels
    rows.forEach((line,i)=>{
      if(!line.trim() || /^\s*(#|\/\/)/.test(line))return
      const match=!line.includes('|') && line.match(/^(\s*([^:：]{1,26})[:：]\s*)(.*)$/)
      const label=match ? fields[match[2].trim().toLowerCase()] || match[2] : '第 '+(i+1)+' 行'
      const row=form.createEl('label',{text:label})
      const field=row.createEl('input')
      field.value=match?match[3]:line
      field.oninput=()=>{
        rows[i]=(match?match[1]:'')+field.value
        source.value=rows.join('\n')
        paint()
      }
    })
  }
  control('fields').onclick=()=>tab(false)
  control('code').onclick=()=>tab(true)

  function load(raw) {
    const {body,style}=componentStyle(raw)
    source.value=body
    width.value=style.w || ({sm:460,md:620}[style.width] || '')
    widthMode=style.width==='full'?'full':''
    height.value=style.h || ''
    scale.value=Math.round((Number(style.scale)||1)*100)
    align.value=style.align==='center'?'center':'left'
    border.value=style.borderstyle?.toLowerCase() || (style.borderwidth?'solid':'default')
    if (!border.value) border.value='default'
    options={...style}
    for (const key of ['w','width','h','scale','align','borderstyle']) delete options[key]
    // Restoring an original style header must preserve its exact spelling and order.
    current.loaded=raw
    current.normalized=value()
    const plain=['mermaid','sketch-row','sketch-html','sketch-canvas','sketch-text','sketch-live','sketch-draft'].includes(current.name) ||
      body.length>8000 || body.split('\n').length>60
    control('fields').disabled=plain
    tab(plain)
    paint()
  }
  control('reset').onclick=()=>load(current.original)
  control('cancel').onclick=()=>dialog.close()
  dialog.oncancel=e=>{if(saving)e.preventDefault()}
  dialog.onclose=()=>{preview.replaceChildren();form.replaceChildren();source.value='';current=null}
  save.onclick=async()=>{
    if (saving || save.disabled) return
    const draft=value()
    const text=draft===current.normalized?current.loaded:draft
    if (text===current.source) return dialog.close()
    saving=true
    dialog.querySelector('.component-work').inert=true
    control('cancel').disabled=control('reset').disabled=save.disabled=true
    try {
      const {chat_id,message_id,from,revision}=current
      const reset=text===current.original
      await api('/api/component',{chat_id,message_id,block:from,revision,source:reset?null:text})
      dialog.close()
      notify(reset?'已恢复 Hermes 原版':'组件已保存到 NAS')
    } catch(e) {
      error.textContent=e.message
      error.hidden=false
    } finally {
      saving=false
      dialog.querySelector('.component-work').inert=false
      control('cancel').disabled=control('reset').disabled=save.disabled=false
      refresh()
    }
  }
  return {render,update,reconcile}
}
