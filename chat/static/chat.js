'use strict'
;(() => {
  const by = id => document.getElementById(id)
  const desk = by('desk'), scroll = by('scroll'), log = by('read'), input = by('input')
  const menu = by('menu'), narrow = matchMedia('(max-width:740px)')
  const pair = by('options').querySelector('a'), logout = by('logout')
  const drafts = new Map()
  const reading = setupReading({by,scroll,log})
  let composeFolder = null, opening = false, locate = ''
  const draftKey = () => chatId || 'new:'+(composeFolder || '')
  const requests = new Set()
  let signingOut = false, device, expired = ''
  let chatId, chats = [], messages = [], revision, pending = false, sending = false
  let issue = '', failedPost, timer, generation = 0, ready = false, jump = true

  function make(tag, cls, label) {
    const node = document.createElement(tag)
    node.className = cls
    if (label != null) node.textContent = label
    return node
  }

  async function api(path, data) {
    const ctrl = new AbortController()
    requests.add(ctrl)
    const timeout = setTimeout(() => ctrl.abort(), 25000)
    const options = {cache:'no-store', redirect:'manual', headers:{'X-Crisp':'1'}, signal:ctrl.signal}
    if (data) {
      options.method = 'POST'
      options.headers['Content-Type'] = 'application/json'
      options.body = JSON.stringify(data)
    }
    try {
      const res = await fetch(path, options)
      if ((device?.access || location.protocol === 'https:') &&
          (res.type === 'opaqueredirect' || res.status === 401 || res.headers.get('Content-Type')?.includes('text/html'))) {
        expired = '请刷新页面重新登录'
        throw new Error(expired)
      }
      if (res.status === 401) location.reload()
      const value = res.status === 204 ? {} : await res.json()
      if (!res.ok) throw new Error(value.error || '暂时无法完成请求')
      return value
    } catch (e) {
      if (e.name === 'AbortError') throw new Error('连接超时，请重试')
      if (e instanceof TypeError || e instanceof SyntaxError) throw new Error('无法连接聊天服务，请检查网络')
      throw e
    } finally {
      clearTimeout(timeout)
      requests.delete(ctrl)
    }
  }

  function requestId() {
    if (crypto.randomUUID) return crypto.randomUUID()
    // Tailscale HTTP supports getRandomValues but may not expose randomUUID.
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), b=>b.toString(16).padStart(2,'0')).join('')
  }

  function timeLabel(value, full = false) {
    const date = new Date(value)
    const time = date.toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false})
    const day = date.toDateString() === new Date().toDateString() ? '今天' :
      date.toLocaleDateString('zh-CN',{month:'numeric',day:'numeric'})
    return full ? day+'  '+time : day === '今天' ? time : day
  }

  let groups = []
  const library = createLibrary({by, make, api, open, current:()=>chatId, refresh:()=>sync(true), notify, narrow, timeLabel})
  // Keep the snapshot separate from the question. The card may be remounted while drafting.
  let reference,previewNext
  const chip = make('div','')
  chip.id = 'live-quote'
  chip.hidden = true
  chip.innerHTML = '<button id="quote-jump" type="button" title="返回引用的组件"><svg aria-hidden="true"><use href="#i-arrow-u-up-left"/></svg><span></span></button>' +
    '<button id="quote-remove" type="button" aria-label="取消引用"><svg aria-hidden="true"><use href="#i-x"/></svg></button>'
  by('composer').before(chip)
  const followLabel=make('label','draft-follow')
  const follow=make('input','')
  follow.type='checkbox'
  followLabel.append(follow,'自动预览新版')
  followLabel.hidden=true
  by('quote-remove').before(followLabel)
  function setReference(value) {
    reference = value
    chip.hidden = !value
    chip.querySelector('span').textContent = value?.text || ''
    followLabel.hidden=!value?.draft
    follow.checked=false
  }
  function payload(question) {
    if(reference?.adjust)return '【调整组件】'+reference.text+'\n'+question
    return reference ? '【Live】'+reference.text+'\n'+question : question
  }
  by('quote-remove').onclick=()=>{
    setReference()
    input.focus({preventScroll:true})
  }
  by('quote-jump').onclick=()=>{
    const index = messages.findIndex(m=>m.id===reference.message)
    const box = log.querySelector('.message[data-index="'+index+'"] [data-block="'+reference.block+'"]')
    if (!box) return notify('未找到引用的组件')
    input.blur()
    box.scrollIntoView({block:box.offsetHeight>scroll.clientHeight?'start':'center'})
  }
  const components = setupComponents({by,log,api,notify,chat:()=>chatId,refresh:()=>sync(true),
    canManage:()=>device?.logged&&!device.access,quote:(text,box,draft)=>{
    if (input.disabled || !text) return
    const message = messages[box.closest('.message').dataset.index]
    setReference({message:message.id,block:box.dataset.block,text,draft,adjust:box.dataset.kind==='sketch-draft'})
    input.focus({preventScroll:true})
  }})

  function controls() {
    const error = expired || (failedPost && failedPost.chat_id === chatId ? failedPost.error : issue)
    by('problem').hidden = !error
    by('problem').querySelector('span').textContent = error
    by('retry').disabled = sending
    by('retry').textContent = expired ? '刷新' : '重试'
    const trashed = !!library.record(chatId)?.trashed
    components.update(trashed)
    by('trash-banner').hidden = !trashed
    by('composer').hidden = trashed
    input.disabled = !ready || sending || trashed
    chip.hidden = !reference || trashed
    by('quote-remove').disabled = by('quote-jump').disabled = input.disabled
    follow.disabled=input.disabled
    by('send').disabled = input.disabled || !input.value.trim() || pending || !!expired
    by('new-chat').disabled = sending || !!expired
    by('status').classList.toggle('ready',ready && !issue && !expired)
    by('status').textContent = expired ? '需要登录' : issue ? '连接中断' : !ready ? '正在连接' :
      sending ? '正在发送' : pending ? '正在回复…' : '已连接'
    by('welcome').hidden = !!(chatId || messages.length || !ready || sending)
  }

  function entry(m, prev) {
    const self = m.role === 'user', failed = m.status === 'error'
    const node = make('div','message '+(self ? 'user' : 'assistant'))
    const body = make(self ? 'div' : 'article','bubble markdown-rendered')
    node.append(body)
    if (self) body.textContent = m.body
    else if (m.status === 'pending') {
      node.classList.add('waiting')
      body.textContent = 'Hermes 正在回复'
    } else if (failed) {
      node.classList.add('failed')
      body.textContent = m.body || '回复失败'
      if (prev?.role === 'user') {
        const again = make('button','','重试')
        again.onclick = () => {
          if (reference) return notify('请先发送或取消当前引用')
          if (!input.value && !pending) send(prev.body)
          else fill(prev.body)
        }
        node.append(again)
      }
    } else {
      try { components.render(m,body) } catch { body.replaceChildren(make('pre','',m.body)) }
      if (body.querySelector('.widget, h1, h2, table, pre') || m.body.length > 320) {
        node.classList.add('rich')
        if (body.querySelector('[data-kind="sketch-bar"]') && body.querySelectorAll('.widget').length === 1 &&
            !body.querySelector('h1,h2,table') && m.body.length < 380) node.classList.add('chart')
      }
    }
    if (m.status === 'done') {
      const tool = make('button','tool bubble-tools')
      tool.setAttribute('aria-label','查看消息原文')
      tool.append(by('more').firstElementChild.cloneNode(true))
      tool.onclick = () => showSource(m)
      node.append(tool)
    }
    return node
  }

  function nearEnd() { return scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 64 }
  function last() { scroll.scrollTop = scroll.scrollHeight; by('latest').hidden = true }
  function render(next) {
    // Leave previous interactive components mounted across poll cycles and follow-ups.
    let index = 0
    while (index < messages.length && index < next.length) {
      const a = messages[index], b = next[index]
      if (a.id !== b.id || a.status !== b.status || a.body !== b.body) break
      if (a.revision!==b.revision) {
        reading.close()
        const node = log.querySelector('.message[data-index="'+index+'"]')
        const old = a.edits
        Object.assign(a,b)
        const updated = entry(a,next[index-1])
        // Preserve unrelated flips, selected dates and running timers.
        for (const box of node.querySelectorAll('[data-block]')) {
          const key = box.dataset.block
          if (old?.[key]===a.edits?.[key]) continue
          const replacement = updated.querySelector('[data-block="'+key+'"]')
          if (replacement) components.reconcile(box,replacement)
        }
      }
      next[index] = a
      index++
    }
    const follow = jump || nearEnd()
    if (index !== next.length || index !== messages.length) {
      for (const n of [...log.children]) if (+n.dataset.index >= index) n.remove()
      for (let i = index; i < next.length; i++) {
        const m = next[i], prev = next[i-1]
        if (!prev || new Date(m.created) - new Date(prev.created) > 600000) {
          const time = make('time','date',timeLabel(m.created,true))
          time.dataset.index = i
          log.append(time)
        }
        const n = entry(m,prev)
        n.dataset.index = i
        log.append(n)
        // One explicit opt-in applies only to the immediate reply to this edit.
        if(previewNext && i>previewNext.after && m.role==='assistant' && m.status!=='pending'){
          const edit=previewNext
          previewNext=null
          if(prev?.role==='user'&&prev.body===edit.body&&m.status==='done'&&!m.revision){
            const card=n.querySelector('[data-draft-id="'+edit.id+'"] > crisp-live')
            if(card){
              const previous=log.querySelector('crisp-live[data-side]')
              card.start()
              if(previous?.parentElement.dataset.draftId===edit.id)card.expand('side')
            }
          }
        }
      }
      messages = next
      if (follow && log.lastElementChild && !(opening && reading.resume(chatId))) {
        const end = log.lastElementChild
        if (end.clientHeight > scroll.clientHeight * .9) end.scrollIntoView({block:'start'})
        else last()
      }
    }
    if (locate) reading.find(locate,messages)
    locate = ''
    opening = false
    jump = false
    by('latest').hidden = nearEnd()
  }

  async function sync(force = false) {
    if (sending || signingOut || expired) return
    clearTimeout(timer)
    const version = ++generation
    try {
      if (!device) {
        const info = await api('/api/device')
        if (version !== generation) return
        device = info
        pair.hidden = device.access || !device.mac
        if (device.access) logout.lastChild.textContent = '退出 Cloudflare Access'
        logout.disabled = false
      }
      // A lost HTTP response can follow a committed message. Check its original
      // request ID before offering another send. Never replay it automatically.
      if (failedPost) {
        const sent = failedPost
        const receipt = await api('/api/receipt',{request_id:sent.request_id})
        if (version !== generation) return
        if (receipt.chat_id && sent===failedPost) {
          accepted(receipt.chat_id,sent)
          resize()
          notify('已确认送达，无需重发')
        }
      }
      const result = await api('/api/chats')
      if (version !== generation) return
      let changed = false
      if (chatId === undefined || (!chatId && !chats.length && result.chats.length && !input.value && !failedPost)) {
        const active = result.chats.filter(c=>!c.trashed && !c.archived)
        chatId = (active.find(c=>c.pinned) || active[0])?.id || null
        changed = true
        setUrl()
      }
      const folders = result.folders || []
      const c = result.chats.find(t=>t.id === chatId)
      if (changed || JSON.stringify(result.chats) !== JSON.stringify(chats) || JSON.stringify(folders) !== JSON.stringify(groups)) {
        const removed = c?.trashed && library.record(chatId) && !library.record(chatId).trashed
        chats = result.chats
        groups = folders
        library.update(chats,groups)
        if (removed) {
          open(null,true)
          return
        }
      }
      const target = !chatId && groups.find(f=>f.id===composeFolder)
      by('chat-name').textContent = c?.title || (target ? '新聊天 · '+target.name : '')
      input.placeholder = target ? '发送到「'+target.name+'」' : '发送消息'
      document.title = (c?.title || 'Hermes') + ' · Crisp Desk'
      const current = c && c.updated+'/'+c.status+'/'+c.edit_version
      if (chatId && (force || current !== revision || !current)) {
        const detail = await api('/api/chats/'+encodeURIComponent(chatId))
        if (version !== generation) return
        pending = detail.messages.at(-1)?.status === 'pending'
        by('welcome').hidden = true
        render(detail.messages)
        revision = current
        document.title = (detail.title || 'Hermes') + ' · Crisp Desk'
      }
      ready = true
      issue = ''
    } catch (e) {
      if (version === generation) issue = e.message
    } finally {
      if (version === generation) {
        controls()
        if (!expired && !document.hidden) timer = setTimeout(()=>sync(), pending ? 1500 : 5500)
      }
    }
  }

  function setUrl() {
    history.replaceState(null,'', chatId ? '/?chat='+encodeURIComponent(chatId) : '/')
  }
  function open(id, keepList=false, term='') {
    if (sending || expired) return
    const fromList = desk.classList.contains('show-list')
    if (!keepList) desk.classList.remove('show-list')
    if (id && id===chatId && ready) {
      if (fromList) reading.resume(id)
      if (term) reading.find(term,messages)
      return
    }
    if (!fromList && ready) reading.remember(chatId)
    reading.close()
    if (input.value || reference || failedPost) drafts.set(draftKey(),{body:input.value,reference,failedPost})
    else drafts.delete(draftKey())
    chatId = id
    previewNext=null
    composeFolder = id ? null : library.folderId()
    const draft = drafts.get(draftKey())
    failedPost = draft?.failedPost
    setReference(draft?.reference)
    opening = !!id
    locate = term
    setUrl()
    document.title = 'Hermes · Crisp Desk'
    pending = false
    ready = !id
    revision = null
    messages = []
    log.replaceChildren()
    jump = true
    issue = ''
    input.value = draft?.body || ''
    resize()
    library.paint()
    sync(true)
    if (!id && !keepList) input.focus()
  }

  function accepted(id, request) {
    failedPost = null
    drafts.delete(draftKey())
    chatId = id
    composeFolder = null
    setUrl()
    if (payload(input.value) === request.body) {
      previewNext=reference?.draft&&follow.checked
        ? {id:reference.draft,body:request.body,after:messages.length}:null
      input.value = ''
      setReference()
    }
    pending = true
    jump = true
    revision = null
  }

  async function send(question) {
    if (!ready || sending || pending || expired || library.record(chatId)?.trashed || !question.trim()) return
    const body = payload(question)
    const reuse = failedPost && failedPost.chat_id === chatId && failedPost.body === body
    const request = {chat_id:chatId,body,request_id:reuse ? failedPost.request_id : requestId()}
    if (!chatId) request.folder_id = groups.find(f=>f.id===composeFolder)?.id || null
    sending = true
    generation++
    clearTimeout(timer)
    controls()
    try {
      const result = await api('/api/messages',request)
      accepted(result.chat_id,request)
    } catch(e) {
      failedPost = {...request,error:e.message}
      input.value = question
    } finally {
      sending = false
      resize()
      sync(true)
      if (!narrow.matches) input.focus()
    }
  }

  function resize() {
    input.style.height = 'auto'
    input.style.height = input.scrollHeight + 'px'
    controls()
  }
  function fill(s) {
    if (input.value && input.value !== s) return notify('请先发送或清空当前输入')
    input.value = s
    resize()
    input.focus()
  }
  input.oninput = () => {
    if (failedPost && failedPost.chat_id === chatId && !input.value) failedPost = null
    resize()
  }
  let imeEnd = 0
  input.oncompositionend = () => { imeEnd = Date.now() }
  input.onkeydown = e => {
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing || e.keyCode === 229 || Date.now()-imeEnd<65) return
    if (pending || matchMedia('(pointer:coarse)').matches) return
    e.preventDefault()
    if (!e.repeat) send(input.value)
  }
  by('composer').onsubmit = e => { e.preventDefault(); send(input.value) }
  by('retry').onclick = () => {
    if (expired) return location.reload()
    if (failedPost && failedPost.chat_id === chatId) send(input.value)
    else sync(true)
  }
  by('previous').onclick = () => { reading.remember(chatId); desk.classList.add('show-list'); input.blur() }
  by('new-chat').onclick = () => { library.newChat(); open(null) }
  by('latest').onclick = last
  scroll.onscroll = () => { by('latest').hidden = nearEnd() }
  document.querySelectorAll('[data-example]').forEach(b=>b.onclick=()=>fill(b.dataset.example))

  let toastTimer
  function notify(text) {
    const n=by('notice')
    n.textContent = text
    n.hidden=false
    clearTimeout(toastTimer)
    toastTimer=setTimeout(()=>n.hidden=true,2600)
  }
  function saveMD(body,title) {
    const a=document.createElement('a')
    a.download = 'Hermes-'+(title || '聊天').replace(/[^\p{L}\p{N} ._-]/gu,'').slice(0,40)+'.md'
    a.href = URL.createObjectURL(new Blob([body],{type:'text/markdown;charset=utf-8'}))
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),5000)
  }
  function showSource(message) {
    by('options').hidden=true
    by('source').hidden=false
    const text=by('source').querySelector('pre'), version=by('source-version')
    version.hidden=!message.display || message.display===message.body
    function show(original) {
      by('menu-title').textContent=original?'Markdown 原文':'编辑后的 Markdown'
      version.textContent=original?'查看编辑版':'查看 Hermes 原文'
      text.textContent=original?message.body:message.display
      text.scrollTop=0
      version.onclick=()=>show(!original)
    }
    show(version.hidden)
    by('copy').onclick=async()=>{
      try { await navigator.clipboard.writeText(text.textContent); menu.close(); notify('已复制') }
      catch {
        const range = document.createRange()
        range.selectNodeContents(text)
        const sel=getSelection()
        sel.removeAllRanges()
        sel.addRange(range)
        if (document.execCommand?.('copy')) { menu.close(); notify('已复制') }
        else by('menu-title').textContent='已选中原文，请手动复制'
      }
    }
    by('download').onclick=()=>saveMD(text.textContent,message.created)
    if (!menu.open) menu.showModal()
  }
  pair.hidden = true
  logout.disabled = true
  by('more').onclick=()=>{
    const answer = [...messages].reverse().find(m=>m.role==='assistant' && m.status==='done')
    by('menu-title').textContent='聊天选项'
    by('options').hidden=false
    by('source').hidden=true
    by('manage-current').hidden=!library.record(chatId)
    by('show-source').hidden=!answer
    by('show-source').onclick=()=>showSource(answer)
    by('export').hidden=!messages.some(m=>m.status==='done')
    menu.showModal()
  }
  menu.querySelector('.dialog-head button').onclick=()=>menu.close()
  menu.onclick=e=>{if(e.target===menu)menu.close()}
  by('start').onclick=()=>{menu.close();by('new-chat').click()}
  by('export').onclick=()=>{
    const body = messages.filter(m=>m.status==='done').map(m=>'## '+(m.role==='user'?'我':'Hermes')+'\n\n'+(m.display??m.body)).join('\n\n')
    saveMD(body,chats.find(c=>c.id===chatId)?.title)
    menu.close()
  }
  logout.onclick=async()=>{
    if (signingOut || sending) return
    if (device.access && !confirm('退出后，其他使用同一 Cloudflare Access 登录的应用也可能需要重新验证。确认退出？')) return
    signingOut = true
    generation++
    clearTimeout(timer)
    for (const ctrl of requests) ctrl.abort()
    try {
      if (!device.access) await api('/api/logout',{})
      document.body.replaceChildren()
      location.replace(device.access ? '/cdn-cgi/access/logout' : '/')
    } catch (e) {
      signingOut = false
      menu.close()
      notify(e.message)
      sync(true)
    }
  }

  function layout() {
    const atEnd = nearEnd()
    scroll.classList.toggle('narrow',narrow.matches)
    if (!narrow.matches) desk.classList.remove('show-list')
    if (window.visualViewport && visualViewport.scale===1)
      desk.style.setProperty('--height',visualViewport.height+'px')
    if (atEnd) last()
  }
  window.visualViewport?.addEventListener('resize',layout)
  narrow.addEventListener('change',layout)
  document.onvisibilitychange=()=>{if (!document.hidden) sync(true)}
  window.addEventListener('online',()=>sync(true))
  window.addEventListener('pageshow',e=>{if(e.persisted)sync(true)})
  if ('serviceWorker' in navigator && (location.protocol==='https:' || location.hostname==='localhost'))
    navigator.serviceWorker.register('/sw.js').catch(()=>{})
  chatId = new URLSearchParams(location.search).get('chat') || undefined
  setupAppearance({by,desk,narrow,scroll,nearEnd,last,notify})
  layout()
  sync(true)
})()
