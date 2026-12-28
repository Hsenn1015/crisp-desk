'use strict'

// Drafts and installed components share the same sandbox. Only host controls can install.
let addonLibrary

function addonLines(fields) {
  return Object.entries(fields).map(([k,v])=>k+': '+v).join('\n')
}

function addonFields(source,allowNames=false) {
  const fields=Object.create(null)
  for(let line of source.split('\n')){
    if(!line.trim())continue
    if(allowNames&&!/[:：]/.test(line))line+=':'
    const pair=line.match(/^\s*([^:：]+?)\s*[:：]\s*(.*)$/)
    if(!pair || Object.hasOwn(fields,pair[1]))return null
    fields[pair[1]]=pair[2].trim()
  }
  return fields
}

function addonPreview(el,item,fields){
  const head=el.createDiv('addon-head')
  head.createEl('strong',{text:item.name})
  if(item.interactive)head.createSpan({text:'Live'})
  const grid=el.createDiv('addon-grid')
  for(const [label,value] of Object.entries(fields)){
    const cell=grid.createDiv()
    cell.createSpan({text:label})
    cell.createEl('b',{text:value || '—'})
  }
}

function renderAddon(box,id,source,chat) {
  box.addonSource=source
  const preview=document.createElement('section')
  preview.className='addon-preview'
  box.prepend(preview)
  const fallback=reason=>{
    preview.replaceChildren()
    preview.createEl('strong',{text:id+' · '+reason})
    preview.createDiv({cls:'addon-plain',text:source})
  }
  const fields=addonFields(source)
  if(!fields)return fallback('请按每行一个「字段: 内容」填写')
  box.redrawAddon=()=>{
    const item=addonLibrary.items.get(id)
    if(!item?.enabled)return fallback(item?'组件已停用':'未安装此组件')
    if(Object.keys(fields).some(k=>!Object.hasOwn(item.fields,k)))return fallback('请核对组件字段')
    preview.replaceChildren()
    if(item.interactive && chat){
      preview.remove()
      renderLive(box,source,{title:item.name,description:item.description,version:item.version,fields,
        load:async()=>{
          const {item:latest}=await box.liveAPI('/api/addons/'+id)
          if(latest.version!==item.version || !latest.interactive)throw new Error('组件版本已更新，请刷新')
          return latest.html
        }})
    }else{
      addonPreview(preview,item,fields)
      if(chat){
        const button=preview.createEl('button',{cls:'addon-quote',text:'带入追问',attr:{type:'button'}})
        button.onclick=()=>box.quoteLive((item.name+' · '+addonLines(fields).replaceAll('\n','，')).slice(0,240))
      }
    }
  }
  if(addonLibrary.ready)box.redrawAddon()
  else{
    preview.textContent='正在读取组件…'
    addonLibrary.read().then(()=>{if(preview.isConnected)box.redrawAddon()}).catch(()=>fallback('组件目录暂不可用'))
  }
}

// A draft is just a template in the reply. Only a click in the host can install it.
function parseDraft(raw){
  const split=raw.match(/^\s*---[ \t]*$/m)
  const manifest=JSON.parse(split?raw.slice(0,split.index):raw)
  const {id,name,version='1.0.0',description='',fields}=manifest
  const html=split?raw.slice(split.index+split[0].length).trim():(manifest.html??'')
  const line=(s,max)=>typeof s==='string'&&s.length<=max&&!/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(s)
  if(!line(id,40)||!/^[a-z][a-z0-9-]*$/.test(id)||!line(name,48)||!name.trim()||
     !line(version,32)||!/^\d+\.\d+\.\d+$/.test(version)||!line(description,180)||
     !fields||typeof fields!=='object'||Array.isArray(fields)||
     !Object.keys(fields).length||Object.keys(fields).length>16||
     Object.entries(fields).some(([k,v])=>!/^[\u3400-\u4dbf\u4e00-\u9fffA-Za-z0-9 _-]{1,24}$/.test(k)||
       k!==k.trim()||['__proto__','prototype','constructor'].includes(k)||!line(v,500))||
     typeof html!=='string'||(split&&(!html||manifest.html))||
     (html&&(!/^\s*(?:<!doctype\s+html\s*>|<html\b)/i.test(html)||!/<\/html>\s*$/i.test(html))))
    throw new Error('请检查组件声明和完整页面')
  return {id,name:name.trim(),version,description:description.trim(),
    fields:Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.trim()])),html}
}

function renderDraft(box,source,chat){
  let item
  try{item=parseDraft(source)}catch{
    const note=box.createDiv('addon-preview')
    note.createEl('strong',{text:'草稿格式有误，暂时无法预览'})
    if(chat)note.createEl('button',{cls:'addon-quote',text:'请 Hermes 修复',attr:{type:'button'}}).onclick=()=>
      box.adjustDraft('请修复上条 sketch-draft 的 JSON、字段或 HTML，返回完整草稿。')
    return
  }
  const fields={...item.fields}
  const title=item.name+' · v'+item.version
  const live=item.html&&chat?renderLive(box,item.html,{draft:true,title,fields,
    description:item.description||'交互草稿 · 点击预览后运行',load:()=>item.html}):null
  const face=live||box.createDiv('addon-preview')
  if(!live)addonPreview(face,{name:title,interactive:!!item.html},fields)
  if(!chat)return
  box.dataset.draftId=item.id
  const form=face.createDiv('draft-fields')
  form.hidden=true
  let timer
  for(const [i,key] of Object.keys(fields).entries()){
    const label=form.createEl('label',{text:key})
    const input=label.createEl('input',{attr:{type:'text',maxlength:'500'}})
    input.value=fields[key]
    input.oninput=()=>{
      fields[key]=input.value
      if(!live)face.querySelectorAll('.addon-grid b')[i].textContent=input.value||'—'
      else{
        clearTimeout(timer)
        timer=setTimeout(()=>{
          if(live.isConnected&&live.hasAttribute('data-running'))live.start(false,true)
        },250)
      }
    }
  }
  form.createDiv({cls:'addon-info',text:'仅试填，收藏保留原模板。'})
  const actions=face.createDiv('draft-actions')
  const button=(text,cls='')=>actions.createEl('button',{text,cls,attr:{type:'button'}})
  const edit=button('试填')
  edit.onclick=()=>{
    form.hidden=!form.hidden
    edit.textContent=form.hidden?'试填':'收起试填'
    if(!form.hidden)form.querySelector('input').focus()
  }
  button('继续调整').onclick=()=>{
    if(live&&!live.hasAttribute('data-side'))live.expand('')
    box.adjustDraft(title+'（'+item.id+'）',item.id)
  }
  const save=button('收藏为组件','draft-save')
  save.disabled=true
  const feedback=face.createDiv({cls:'draft-feedback',attr:{role:'status'}})
  if(!addonLibrary.canManage()){
    save.hidden=true
    feedback.textContent='从已配对设备的私网入口打开，即可收藏。'
    return
  }
  let target
  box.refreshDraft=async()=>{
    const saved=addonLibrary.items
    target=item
    for(let i=0;i<2;i++){
      box.dataset.favoriteId=target.id
      const found=saved.get(target.id)
      if(!found){
        save.disabled=false
        save.textContent=i?'另存为组件':'收藏为组件'
        feedback.textContent=i?'已收藏其他版本，可另存一份。':''
        return
      }
      if(found.version===target.version&&found.name===target.name&&found.description===target.description&&
         found.interactive===!!target.html&&JSON.stringify(found.fields)===JSON.stringify(target.fields)&&
         (!target.html||!found.enabled||(await addonLibrary.get(target.id)).html===target.html)){
        save.textContent=found.enabled?'已收藏':'已停用'
        save.disabled=true
        feedback.textContent=found.enabled?'':'可在组件管理中重新启用。'
        return
      }
      const suffix='-v'+item.version.replaceAll('.','-')
      target={...item,id:item.id.slice(0,40-suffix.length)+suffix}
    }
    save.disabled=true
    feedback.textContent='此版本号已被使用，请让 Hermes 提升版本后重试。'
  }
  save.onclick=async()=>{
    if(save.disabled||!box.isConnected||box.closest('.no-edit'))return
    save.disabled=true
    try{
      await addonLibrary.favorite(target)
      feedback.textContent='可在「组件管理」中带入聊天'
    }catch(e){
      save.disabled=false
      feedback.textContent=e.message
      // Another device may have collected it, or the response may have been lost.
      try{
        await addonLibrary.read()
        if(addonLibrary.items.has(target.id))await box.refreshDraft()
      }catch{}
    }
  }
  const ready=addonLibrary.ready?Promise.resolve():addonLibrary.read()
  ready.then(box.refreshDraft).catch(()=>{feedback.textContent='无法确认收藏状态，请刷新。'})
}

function setupAddons({by,api,notify,canManage}){
  const dialog=by('addons-panel'),body=by('addons-body'),msg=by('addons-msg')
  let loading
  addonLibrary={
    items:new Map(),ready:false,canManage,
    get:async id=>(await api('/api/addons/'+id)).item,
    favorite:item=>change({action:'install',item},item.id,false),
    read(){
      if(!loading)loading=api('/api/addons').then(data=>{
        addonLibrary.items=new Map(data.items.map(i=>[i.id,i]))
        addonLibrary.ready=true
        return data
      }).finally(()=>{loading=null})
      return loading
    }
  }
  const info=(node,text)=>node.createDiv({cls:'addon-info',text})
  function button(parent,label,fn,cls=''){
    const el=parent.createEl('button',{cls,text:label,attr:{type:'button'}})
    el.onclick=async()=>{
      msg.textContent=''
      el.disabled=true
      try{await fn()}catch(e){msg.textContent=e.message}
      finally{el.disabled=false}
    }
    return el
  }
  function page(title){
    body.replaceChildren()
    msg.textContent=''
    by('addons-title').textContent=title
    body.scrollTop=0
  }
  async function change(command,id,inDialog=true){
    await api('/api/addons',command)
    if(inDialog)await list()
    else await addonLibrary.read()
    await Promise.all([...document.querySelectorAll('#read [data-draft-id]')]
      .filter(box=>id===box.dataset.draftId||id===box.dataset.favoriteId)
      .map(box=>box.refreshDraft?.()))
    for(const box of document.querySelectorAll('#read [data-kind="sketch-x-'+id+'"]')){
      const old=box.querySelector(':scope > crisp-live, :scope > .addon-preview')
      if(!old)continue
      const raw=box.addonSource
      old.remove()
      renderAddon(box,id,raw,true)
    }
  }
  function draft(item){
    const input=by('input')
    if(input.disabled||by('composer').hidden)throw new Error('请先打开可发言的聊天')
    const line=item?'请用「'+item.name+'」组件（围栏名 sketch-x-'+item.id+'，每行一个字段，字段为'+Object.keys(item.fields).join('、')+'）展示以下内容。'
      :'帮我创建一个可收藏的组件，'
    if(!input.value.startsWith(line)) input.value=line+'\n'+input.value
    input.dispatchEvent(new Event('input'))
    dialog.close()
    input.focus()
  }
  function download(item){
    const {id,name,description,version,fields,html}=item
    const data={id,name,version,description,fields}
    if(html)data.html=html
    const link=document.createElement('a')
    link.download=id+'.json'
    link.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
    link.click()
    setTimeout(()=>URL.revokeObjectURL(link.href),3000)
  }
  function preview(item,installed){
    page(installed?'组件预览':'确认导入')
    const top=body.createDiv('addon-tools')
    button(top,'返回列表',list)
    info(body,'sketch-x-'+item.id+'  ·  '+(item.version||'1.0.0'))
    if(item.description)info(body,item.description)
    const sample=body.createDiv('addon-preview')
    addonPreview(sample,item,item.fields)
    const actions=body.createDiv('addon-tools')
    if(item.html){
      info(body,'包含交互脚本。仅运行信任的内容，勿在演示中输入敏感信息。')
      button(actions,'试运行',()=>{
        const box=body.createDiv('addon-test')
        box.liveAPI=api
        renderLive(box,item.html,{title:item.name,fields:item.fields,load:()=>item.html,preview:true})
        box.querySelector('.live-run').click()
        actions.querySelector('button').hidden=true
      })
    }
    if(installed){
      button(actions,'导出',()=>download(item))
      button(actions,'带入聊天',()=>draft(item),'addon-primary')
    }else{
      button(actions,'确认安装',async()=>{
        await change({action:'install',item},item.id)
        notify('组件已安装')
      },'addon-primary')
    }
  }
  function create(){
    page('新建卡片')
    const form=body.createDiv('addon-form')
    function field(label,hint,multi){
      const line=form.createEl('label',{text:label})
      return line.createEl(multi?'textarea':'input',{attr:{placeholder:hint}})
    }
    const name=field('组件名称','例如 读书摘记')
    const rows=field('字段 · 每行一项，示例值选填','书名\n进度: 第一章\n摘记',true)
    const description=field('用途（选填）','什么情况下使用这张卡片')
    const generated='card-'+Date.now().toString(36)
    const id=field('组件 ID（选填）','自动生成 '+generated)
    const sample=body.createDiv('addon-preview')
    const current=()=>({name:name.value.trim(),id:id.value.trim()||generated,description:description.value.trim(),fields:addonFields(rows.value,true)})
    form.oninput=()=>{
      const {name,fields}=current()
      sample.hidden=!fields||!Object.keys(fields).length
      sample.replaceChildren()
      if(!sample.hidden)addonPreview(sample,{name:name||'新卡片'},fields)
    }
    form.oninput()
    const actions=body.createDiv('addon-tools')
    button(actions,'取消',list)
    button(actions,'创建并启用',async()=>{
      const item=current()
      if(!item.name)throw new Error('请填写组件名称')
      if(!item.fields||!Object.keys(item.fields).length)throw new Error('请一行填写一个字段名，字段不可重复')
      await change({action:'install',item},item.id)
      notify('组件已创建')
    },'addon-primary')
    name.focus()
  }
  async function list(){
    page('组件管理')
    const {items,errors}=await addonLibrary.read()
    const tools=body.createDiv('addon-tools')
    tools.createEl('strong',{text:'自定义组件 · '+items.length})
    if(canManage()){
      const file=tools.createEl('input',{attr:{type:'file',accept:'.json,application/json'}})
      file.hidden=true
      file.onchange=async()=>{
        const f=file.files[0]
        if(!f)return
        file.value=''
        try{
          if(f.size>2228224)throw new Error('文件过大')
          const item=JSON.parse(await f.text())
          if(!item || typeof item.name!=='string' || typeof item.id!=='string' || !/^[a-z][a-z0-9-]{0,39}$/.test(item.id) ||
             !item.fields || typeof item.fields!=='object' || Array.isArray(item.fields) ||
             Object.keys(item.fields).length>16 || Object.values(item.fields).some(v=>typeof v!=='string') ||
             (item.html && typeof item.html!=='string'))throw new Error('组件文件格式有误')
          preview({...item,interactive:!!item.html},false)
        }catch(e){msg.textContent=e instanceof SyntaxError?'请选择有效的 JSON 文件':e.message}
      }
      button(tools,'导入',()=>file.click())
      button(tools,'新建卡片',create,'addon-primary')
      button(tools,'让 Hermes 创建',()=>draft(),'addon-use')
    }else info(body,'请用已配对的设备从私网打开聊天，安装和管理组件。')
    if(!items.length)info(body,'创建一张字段卡片，或导入带交互页面的 JSON 文件。内置组件始终可用。')
    for(const item of items){
      const row=body.createDiv('addon-row')
      const desc=row.createDiv()
      desc.createEl('strong',{text:item.name})
      info(desc,(item.interactive?'交互':'卡片')+' · '+item.id+' · v'+item.version)
      if(item.enabled){
        button(row,'预览',async()=>preview((await api('/api/addons/'+item.id)).item,true))
        button(row,'带入聊天',()=>draft(item),'addon-use')
      }else info(row,'已停用')
      if(canManage())button(row,item.enabled?'停用':'启用',()=>change({action:item.enabled?'disable':'enable',id:item.id},item.id))
    }
    msg.textContent=errors.join('\n')
  }
  by('addons-open').onclick=async()=>{
    by('menu').close()
    page('组件管理')
    dialog.showModal()
    try{
      await list()
    }catch(e){msg.textContent=e.message}
  }
  by('addons-close').onclick=()=>dialog.close()
  dialog.onclose=()=>body.replaceChildren()
}
