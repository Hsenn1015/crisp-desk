'use strict'
// Keep the list and its filters independent of the mounted message components.
function createLibrary({by, make, api, open, current, refresh, notify, narrow, timeLabel}) {
  let chats = [], folders = [], scope = 'all', selecting = false
  let hits = null, searchTimer, searchVersion = 0, searching = false, saving = false
  const selected = new Set()
  const query = by('query'), edit = by('edit-dialog'), rowMenu = by('row-menu')
  const scopeMenu = by('scope-menu'), move = by('move-dialog')
  const categories = {all:'全部聊天', none:'未分类', archive:'已归档', trash:'回收站'}
  const actions = {
    rename:['pencil-simple','重命名'], move:['folder-simple','移动到分类'],
    pin:['push-pin','置顶'], unpin:['push-pin-slash','取消置顶'],
    archive:['archive','归档'], unarchive:['arrow-u-up-left','取消归档'],
    trash:['trash','移至回收站'], restore:['arrow-u-up-left','恢复聊天']
  }
  const folder = id => folders.find(f=>f.id===id)
  const folderId = () => folder(scope)?.id || null
  const record = id => chats.find(c=>c.id===id)
  function icon(name) {
    const el = by('more').firstElementChild.cloneNode(true)
    el.firstElementChild.setAttribute('href','#i-'+name)
    el.setAttribute('aria-hidden','true')
    return el
  }
  function button(name, text, click, cls = '') {
    const b = make('button',cls)
    b.append(icon(name))
    if (text) b.append(make('span','',text))
    b.onclick = click
    return b
  }
  function show(dialog, anchor) {
    dialog.style.removeProperty('left')
    dialog.style.removeProperty('top')
    dialog.showModal()
    if (!anchor || narrow.matches) return
    const r = anchor.getBoundingClientRect()
    const w = dialog.offsetWidth, h = dialog.offsetHeight
    dialog.style.left = Math.max(8,Math.min(r.left,innerWidth-w-10))+'px'
    const top = r.bottom+4+h < innerHeight ? r.bottom+4 : Math.max(10,r.top-h-4)
    dialog.style.top = top+'px'
  }
  for (const d of [scopeMenu,rowMenu,edit,move]) {
    d.onclick = e => {
      if (e.target !== d || saving) return
      const r = d.getBoundingClientRect()
      if (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) d.close()
    }
    d.oncancel = e => { if (saving) e.preventDefault() }
  }

  function belongs(c, category) {
    if (category==='trash') return c.trashed
    if (c.trashed) return false
    if (category==='archive') return c.archived
    return !c.archived && (category==='all' || (category==='none' ? !c.folder_id : c.folder_id===category))
  }
  function choose(id) {
    scope = id
    selecting = false
    selected.clear()
    query.value = ''
    query.dispatchEvent(new Event('input'))
  }
  function search(recheck = false) {
    const q = query.value.trim()
    clearTimeout(searchTimer)
    const version = ++searchVersion
    searching = !!q
    if (!recheck) {
      selected.clear()
      hits = q ? new Set() : null
    }
    if (!q) return paint()
    paint()
    searchTimer = setTimeout(async()=>{
      try {
        const data = await api('/api/search?q='+encodeURIComponent(q))
        if (version !== searchVersion) return
        hits = new Set(data.ids)
      } catch (e) {
        if (version !== searchVersion) return
        hits = new Set()
        notify(e.message)
      }
      searching = false
      paint()
    },200)
  }
  function paint() {
    const label = categories[scope] || folder(scope)?.name
    by('scope').firstElementChild.textContent = label
    by('scope').title = label+' · 切换或管理分类'
    by('select-chats').setAttribute('aria-pressed', selecting)
    for (const b of by('library-footer').children) b.setAttribute('aria-pressed',b.dataset.scope===scope)
    const items = chats.filter(c=>belongs(c,scope) && (!hits || hits.has(c.id)))
      .sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned))
    const visible = new Set(items.map(c=>c.id))
    for (const id of selected) if (!visible.has(id)) selected.delete(id)
    const rows = []
    for (const c of items) {
      const wrap = make('div','chat-row')
      const row = make('button','chat')
      const info = make('div','chat-info'), head = make('div','chat-title')
      if (c.pinned) head.append(icon('push-pin'))
      head.append(make('span','',c.title || 'Hermes'),make('time','',timeLabel(c.updated)))
      const preview = make('div','chat-preview')
      const group = folder(c.folder_id)
      if (group && group.id !== scope) {
        const tag = make('span','folder-label',group.name)
        tag.prepend(icon('folder-simple'))
        preview.append(tag)
      }
      const text = c.status==='pending' ? '正在回复…' : c.preview
      preview.append(make('span','excerpt',text || 'Hermes'))
      info.append(head,preview)
      row.title = c.title
      row.setAttribute('aria-current',String(!selecting && c.id===current()))
      if (selecting) {
        row.setAttribute('aria-pressed',selected.has(c.id))
        row.append(make('span','checkmark'))
        row.onclick = () => {
          if (selected.has(c.id)) selected.delete(c.id)
          else selected.add(c.id)
          row.setAttribute('aria-pressed',selected.has(c.id))
          batch(items)
        }
      } else {
        row.onclick = () => open(c.id,false,query.value.trim())
        const more = button('dots-three','',()=>manage(c,more),'row-more tool')
        more.setAttribute('aria-label','管理聊天 '+c.title)
        more.setAttribute('aria-haspopup','dialog')
        wrap.append(more)
        wrap.oncontextmenu = e => { e.preventDefault(); manage(c,more) }
      }
      row.append(info)
      wrap.prepend(row)
      rows.push(wrap)
    }
    if (!rows.length) rows.push(make('p','empty',searching ? '正在搜索…' : query.value.trim() ? '没有匹配的聊天' :
      scope==='trash' ? '回收站是空的' : scope==='archive' ? '还没有已归档的聊天' : '还没有聊天记录'))
    by('chats').replaceChildren(...rows)
    batch(items)
  }

  function batch(items) {
    const bar = by('batch')
    bar.hidden = !selecting
    if (!selecting) return
    const all = items.length && selected.size===items.length
    const toggle = make('button','',all ? '取消全选' : '全选')
    toggle.disabled = searching || !items.length
    toggle.onclick = () => {
      if (all) selected.clear()
      else for (const c of items) selected.add(c.id)
      paint()
    }
    const done = make('button','','完成')
    done.onclick = () => by('select-chats').click()
    bar.replaceChildren(toggle,make('span','','已选 '+selected.size),done)
    const tools = make('div','batch-actions')
    for (const key of scope==='trash' ? ['restore'] : ['move',scope==='archive'?'unarchive':'archive','trash']) {
      const [name,label] = actions[key]
      const b = button(name,'',()=>act(key,[...selected]),key==='trash'?'danger':'')
      b.disabled = searching || !selected.size
      b.title = label
      b.setAttribute('aria-label',label)
      b.dataset.action = key
      tools.append(b)
    }
    bar.append(tools)
  }

  async function save(path, data, message, dialog, after) {
    if (saving) return
    saving = true
    try {
      const value = await api('/api/'+path,data)
      selecting = false
      selected.clear()
      await refresh()
      paint()
      after?.(value)
      dialog?.close()
      notify(message)
    } catch(e) {
      if (dialog===edit) {
        by('edit-error').hidden = false
        by('edit-error').textContent = e.message
      } else {
        dialog?.close()
        notify(e.message)
      }
    } finally { saving = false }
  }
  function ask(title, description, value, confirm, submit, max=96) {
    const field = edit.querySelector('input'), ok = edit.querySelector('[type=submit]')
    by('edit-title').textContent = title
    by('edit-description').textContent = description
    by('edit-error').hidden = true
    field.hidden = field.disabled = value===null
    field.required = !field.disabled
    field.maxLength = max
    field.value = value || ''
    ok.textContent = confirm
    ok.classList.toggle('destructive',field.disabled)
    edit.querySelector('[type=button]').onclick = () => { if (!saving) edit.close() }
    edit.querySelector('form').onsubmit = e => { e.preventDefault(); submit(field.value.trim()) }
    show(edit)
    if (!field.hidden) field.select()
  }
  function editFolder(action, f, ids) {
    scopeMenu.close()
    const removing = action==='delete'
    const title = removing ? '删除分类「'+f.name+'」？' : f ? '重命名分类' : '新建分类'
    ask(title,removing ? '聊天记录会保留，分类标记将移除。' : '分类名称',removing ? null : f?.name || '',
      removing ? '删除分类' : '保存',name=>save('folders',{action,id:f?.id,name:removing ? undefined : name},
        removing ? '分类已删除' : '分类已保存',edit, result=>{
          if (!f) {
            if (ids) showMove(ids)
            else choose(result.id)
          }
        }),32)
  }
  function showScopes() {
    scopeMenu.replaceChildren()
    function option(id, name, symbol) {
      const row = make('div','scope-row')
      const b = button(symbol,name,()=>{scopeMenu.close();choose(id)})
      b.setAttribute('aria-pressed',scope===id)
      b.append(make('small','',chats.filter(c=>belongs(c,id)).length))
      row.append(b)
      const f = folder(id)
      if (f) {
        for (const [key,icon,label] of [['rename','pencil-simple','重命名分类'],['delete','trash','删除分类']]) {
          const edit = button(icon,'',()=>editFolder(key,f),'tool')
          edit.title = label
          edit.setAttribute('aria-label',label+' '+name)
          row.append(edit)
        }
      }
      scopeMenu.append(row)
    }
    option('all',categories.all,'chat-circle')
    option('none',categories.none,'folder-simple-dashed')
    for (const f of folders) option(f.id,f.name,'folder-simple')
    scopeMenu.append(button('folder-simple-plus','新建分类',()=>editFolder('create')),make('hr',''))
    option('archive',categories.archive,'archive')
    option('trash',categories.trash,'trash')
    show(scopeMenu,by('scope'))
  }

  function showMove(ids) {
    move.replaceChildren(make('h2','','移动到分类'))
    for (const f of [{id:null,name:'未分类'},...folders]) {
      const b = button(f.id?'folder-simple':'folder-simple-dashed',f.name,()=>
        save('manage',{ids,action:'move',folder_id:f.id},'已移到「'+f.name+'」',move))
      if (ids.every(id=>record(id)?.folder_id===f.id)) b.append(icon('check'))
      move.append(b)
    }
    move.append(make('hr',''),button('folder-simple-plus','新建分类',()=>{move.close();editFolder('create',null,ids)}))
    show(move)
  }
  function manage(c, anchor) {
    if (!c) return
    const list = c.trashed ? ['restore'] : ['rename',c.pinned?'unpin':'pin','move',c.archived?'unarchive':'archive','trash']
    rowMenu.replaceChildren(make('div','menu-caption',c.title))
    for (const key of list) {
      const [name,label] = actions[key]
      const b = button(name,label,()=>{rowMenu.close();act(key,[c.id])},key==='trash'?'danger':'')
      b.dataset.action = key
      if (key==='trash') rowMenu.append(make('hr',''))
      rowMenu.append(b)
    }
    show(rowMenu,anchor)
  }
  function act(action, ids) {
    const c = record(ids[0])
    if (!c) return
    if (action==='move') return showMove(ids)
    if (action==='rename') return ask('重命名聊天','聊天标题',c.title,'保存',title=>
      save('manage',{ids,action,title},'标题已更新',edit))
    if (action==='trash') {
      const label = ids.length===1 ? '「'+c.title+'」' : '这 '+ids.length+' 段聊天'
      return ask('移至回收站？',label+' 将从列表移除，可在回收站恢复。不会清除 Hermes 记忆。',null,
        '移至回收站',()=>save('manage',{ids,action},'已移至回收站',edit))
    }
    const message = {archive:'已归档',unarchive:'已取消归档',pin:'已置顶',unpin:'已取消置顶',restore:'已恢复聊天'}
    save('manage',{ids,action},message[action])
  }
  by('scope').onclick = showScopes
  by('add-folder').onclick = () => editFolder('create')
  by('select-chats').onclick = () => { selecting = !selecting; selected.clear(); paint() }
  for (const b of by('library-footer').children) b.onclick = () => choose(scope===b.dataset.scope ? 'all' : b.dataset.scope)
  by('manage-current').onclick = () => { by('menu').close(); manage(record(current()),by('more')) }
  by('restore-chat').onclick = () => act('restore',[current()])
  query.oninput = () => search()
  return {
    folderId, paint, record,
    newChat() { choose(folderId() || 'all') },
    update(next, groups) {
      chats = next
      folders = groups
      if (!(scope in categories) && !folder(scope)) scope='all'
      if (query.value.trim()) search(true)
      else paint()
    }
  }
}
