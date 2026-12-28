'use strict'

// Run HTML only when requested, including an opt-in preview of one draft revision.
class CrispLive extends HTMLElement {
  init(box,source,spec={}) {
    const asset=!spec.load && source.trim().match(/^@asset:\s*([a-z0-9][a-z0-9_-]{0,63})$/)?.[1]
    let title=spec.title || asset || source.match(/<title[^>]*>([^<]{1,80})<\/title>/i)?.[1] || '交互演示'
    let version=spec.version||'', snapshot, progress
    const bar=this.createDiv('live-bar')
    const launch=bar.createEl('button',{cls:'live-run',attr:{type:'button'}})
    const graphic=launch.createSpan({cls:'live-graphic',text:'▷'})
    const caption=launch.createSpan()
    const heading=caption.createEl('strong',{text:title})
    const description=caption.createSpan({text:spec.description||'点击打开交互演示'})
    const go=launch.createSpan({cls:'live-go',text:'运行'})
    const label=bar.createSpan({cls:'live-label',text:title})
    const action=(node,text,fn)=>{
      const b=node.createEl('button',{text,attr:{type:'button'}})
      b.onclick=fn
      return b
    }
    const wide=matchMedia('(min-width:1024px)')
    const side=action(bar,'并排',()=>this.expand('side'))
    const expand=action(bar,'放大',()=>this.expand(this.hasAttribute('popover')?'':'full'))
    const more=action(bar,'•••',()=>options.hidden=!options.hidden)
    more.setAttribute('aria-label','更多操作')
    const options=this.createDiv('live-options')
    const reset=action(options,'重新开始',()=>this.start(true))
    action(options,'停止',()=>this.stop())
    const status=this.createDiv({cls:'live-status',attr:{role:'status'}})
    const stage=this.createDiv('live-stage')
    const bottom=this.createDiv('live-result')
    const result=bottom.createSpan()
    const save=action(bottom,'保存进度',async()=>{
      if(!snapshot||!progress||save.disabled)return
      const record=progress
      save.disabled=true
      try{
        const ack=await box.progress(version,{state:JSON.parse(snapshot),revision:record.revision,key:record.key})
        record.revision=ack.revision
        box.notify('进度已保存，其他设备下次运行时恢复')
      }catch(e){box.notify(e.message)}
      finally{save.disabled=false}
    })
    const quote=action(bottom,'带入追问',()=>{
      if(!this.hasAttribute('data-side'))this.expand('')
      box.quoteLive(result.textContent)
    })
    const buttons=()=>{
      save.hidden=!snapshot||!progress||spec.preview
      quote.hidden=!result.textContent||spec.preview||spec.draft
      bottom.hidden=save.hidden&&quote.hidden
    }
    this.expand=mode=>{
      if(mode){
        const other=document.querySelector('crisp-live[popover]')
        if(other && other!==this)other.expand('')
        box.style.minHeight=mode==='side'?'44px':box.offsetHeight+'px'
        this.toggleAttribute('data-side',mode==='side')
        this.popover='manual'
        this.showPopover()
      }else if(this.hasAttribute('popover')){
        if(this.matches(':popover-open'))this.hidePopover()
        this.removeAttribute('popover')
        this.removeAttribute('data-side')
        box.style.minHeight=''
      }
      this.port?.postMessage({expanded:!!mode})
      options.hidden=true
      side.hidden=!!mode||spec.preview||!wide.matches||!this.showPopover
      expand.textContent=mode?'收起':'放大'
    }
    this.stop=(reason='',retainView=false)=>{
      if(this.isConnected&&!retainView)this.expand('')
      this.controller?.abort()
      this.observer?.disconnect()
      this.port?.close()
      this.port=null
      clearTimeout(this.timeout)
      stage.replaceChildren()
      this.removeAttribute('data-running')
      result.textContent=''
      snapshot=progress=null
      bottom.hidden=stage.hidden=side.hidden=expand.hidden=more.hidden=options.hidden=label.hidden=true
      launch.hidden=launch.disabled=false
      go.textContent=reason?'重试':spec.draft?'预览':'运行'
      status.textContent=reason
      status.hidden=!reason
    }
    this.stop()
    launch.onclick=()=>this.start()
    const metadata=asset?Promise.resolve().then(()=>box.liveAPI('/api/live-preview/'+asset)).then(meta=>{
      if(meta.title)heading.textContent=label.textContent=title=meta.title
      if(meta.description)description.textContent=meta.description
      if(meta.version)version=meta.version
      if(meta.cover){
        graphic.textContent=''
        graphic.createEl('img',{attr:{alt:'',src:meta.cover}})
      }
    }).catch(()=>{}):null
    this.start=async(fresh=false,retainView=false)=>{
      this.stop('',retainView)
      const {signal}=this.controller=new AbortController()
      launch.disabled=true
      status.textContent='正在载入…'
      status.hidden=false
      let html=source
      try {
        if(metadata)await metadata
        if(signal.aborted)return
        const [payload,record]=await Promise.all([
          spec.load?spec.load():asset?box.liveAPI('/api/live/'+asset).then(r=>r.html):source,
          box.progress?.(version)
        ])
        if(signal.aborted)return
        html=payload
        progress=record
      } catch(e) {
        if(!signal.aborted)this.stop(e.message)
        return
      }
      if(!/^\s*(?:<!doctype\s+html\s*>|<html\b)/i.test(html))
        return this.stop('需要完整的单文件 HTML 或已登记的资源编号。')
      const frame=document.createElement('iframe')
      frame.title=title
      frame.setAttribute('sandbox','allow-scripts')
      frame.referrerPolicy='no-referrer'
      frame.src='/live-frame.html'
      const isDark=()=>document.body.classList.contains('theme-dark')
      const fail=()=>this.stop('未能启动。请检查连接或查看消息原文。')
      this.timeout=setTimeout(fail,12000)
      const handshake=e=>{
        if(e.source!==frame.contentWindow || e.origin!=='null' || e.data!=='crisp-live-ready' || !e.ports[0])return
        window.removeEventListener('message',handshake)
        const port=this.port=e.ports[0]
        this.observer=new MutationObserver(()=>port.postMessage({dark:isDark()}))
        this.observer.observe(document.body,{attributes:true,attributeFilter:['class']})
        let issue=false, sizes=0
        port.onmessage=({data})=>{
          if(signal.aborted||!data)return
          if(data.left)return fail()
          if(data.ready){
            clearTimeout(this.timeout)
            status.hidden=!issue
            reset.disabled=false
            side.hidden=spec.preview||this.hasAttribute('popover')||!wide.matches||!this.showPopover
            expand.hidden=spec.preview||!this.showPopover
            if(progress?.state&&!fresh)box.notify('已恢复保存的进度')
            requestAnimationFrame(()=>{
              const viewport=this.closest('#scroll')
              if(signal.aborted||!viewport||this.hasAttribute('popover'))return
              const bounds=viewport.getBoundingClientRect(),rect=this.getBoundingClientRect()
              if(rect.top<bounds.bottom && rect.bottom>bounds.bottom-8)
                viewport.scrollTop+=Math.max(0,rect.top-bounds.top-8)
            })
          }
          if(data.error){
            issue=true
            status.textContent='演示运行出错，可重新开始或请 Hermes 修正。'
            status.hidden=false
          }
          if(data.escape)this.expand('')
          if(!asset&&Number.isFinite(data.height)&&!this.hasAttribute('popover')&&sizes<60){
            const height=Math.max(70,Math.min(900,data.height))
            if(Math.abs(frame.offsetHeight-height)>1){
              frame.style.setProperty('--live-height',height+'px')
              sizes++
            }
          }
          if(typeof data.state==='string'){
            result.textContent=data.state.slice(0,240).replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ').trim()
            buttons()
          }
          if(typeof data.snapshot==='string' && data.snapshot.length<=16384){
            snapshot=data.snapshot
            buttons()
          }
        }
        port.postMessage({html,dark:isDark(),fields:spec.fields,state:fresh?null:progress?.state,
          expanded:this.hasAttribute('popover')})
      }
      window.addEventListener('message',handshake,{signal})
      document.addEventListener('keydown',e=>{if(e.key==='Escape')this.expand('')},{signal})
      document.addEventListener('pointerdown',e=>{
        if(!options.hidden && !options.contains(e.target)&&e.target!==more)options.hidden=true
      },{signal})
      wide.addEventListener('change',()=>this.expand(''),{signal})
      this.setAttribute('data-running','')
      launch.hidden=reset.disabled=true
      stage.hidden=label.hidden=more.hidden=false
      stage.append(frame)
    }
  }
  disconnectedCallback(){this.stop()}
}
customElements.define('crisp-live',CrispLive)
function renderLive(box,source,spec) {
  const card=document.createElement('crisp-live')
  card.init(box,source,spec)
  box.prepend(card)
  return card
}
