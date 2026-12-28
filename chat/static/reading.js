'use strict'

// Keep transient reading positions in this tab. No messages are written to browser storage.
function setupReading({by,scroll,log}) {
  const views = new Map(), bar = by('find-hits')
  let hits = [], cursor = 0, fallback
  const top = el => el.getBoundingClientRect().top - scroll.getBoundingClientRect().top
  const highlighted = 'crisp-current-hit'

  function remember(id) {
    if (!id || !log.childElementCount || !scroll.clientHeight) return
    const y = scroll.getBoundingClientRect().top
    const block = [...log.querySelectorAll('.bubble > *, .user, .date')].find(el=>el.getBoundingClientRect().bottom>y)
    const dates = [...log.querySelectorAll('.day-switch')].map(el=>
      [...el.children].findIndex(b=>b.getAttribute('aria-pressed')==='true'))
    views.set(id,{
      bottom:scroll.scrollHeight-scroll.clientHeight-scroll.scrollTop<2,
      end:log.lastElementChild.dataset.index,
      offset:scroll.scrollTop, dates,
      anchor:block?.parentElement.classList.contains('bubble') && {index:block.closest('[data-index]').dataset.index,
        part:[...block.parentElement.children].indexOf(block), delta:top(block)}
    })
  }

  function resume(id) {
    const view = views.get(id)
    if (!view || !scroll.clientHeight) return false
    log.querySelectorAll('.day-switch').forEach((el,i)=>{
      if (view.dates[i]>0) el.children[view.dates[i]]?.click()
    })
    if (view.bottom) {
      if (view.end!==log.lastElementChild.dataset.index) return false
      scroll.scrollTop = scroll.scrollHeight
      return true
    }
    const a = view.anchor
    const block = a && log.querySelector('.message[data-index="'+a.index+'"] article')?.children[a.part]
    if (block) scroll.scrollTop += top(block) - a.delta
    else scroll.scrollTop = view.offset
    return true
  }

  function clearMark() {
    CSS.highlights?.delete(highlighted)
    fallback?.classList.remove('found-message')
    fallback = null
  }
  function close() {
    clearMark()
    bar.hidden = true
    hits = []
  }
  function go(index) {
    clearMark()
    cursor = (index + hits.length) % hits.length
    const {el,range} = hits[cursor]
    const day = el.closest('.day-panel')
    if (day && !day.classList.contains('is-current'))
      day.closest('.day-view').querySelector('[aria-controls="'+CSS.escape(day.id)+'"]')?.click()
    for (let parent=el.closest('details'); parent; parent=parent.parentElement?.closest('details')) parent.open=true
    const visible = range && range.getClientRects().length
    const target = visible ? range : el.getClientRects().length ? el : el.closest('.message')
    if (visible && CSS.highlights) CSS.highlights.set(highlighted,new Highlight(range))
    else {
      fallback = visible ? el : target
      fallback.classList.add('found-message')
    }
    by('find-count').textContent = (range ? '' : '原文 ') + (cursor+1)+' / '+hits.length
    const rect = target.getBoundingClientRect()
    scroll.scrollTop += top(target) - Math.max(10,(scroll.clientHeight-rect.height)*.42)
    const wrapper = el.closest('.table-wrap,.widget,pre')
    if (wrapper && wrapper.scrollWidth> wrapper.clientWidth)
      wrapper.scrollLeft += rect.left - wrapper.getBoundingClientRect().left - wrapper.clientWidth*.25
  }
  function find(term,messages) {
    close()
    if (!term) return
    const q = term.toLowerCase()
    for (const message of log.querySelectorAll('.message')) {
      const m = messages[message.dataset.index]
      const raw = m.display ?? m.body
      if (!raw.toLowerCase().includes(q)) {
        if (raw!==m.body && m.body.toLowerCase().includes(q)) hits.push({el:message})
        continue
      }
      const start = hits.length
      const walker = document.createTreeWalker(message.querySelector('.bubble'),NodeFilter.SHOW_TEXT)
      for (let node=walker.nextNode();node;node=walker.nextNode()) {
        const text = node.data.toLowerCase()
        for (let i=text.indexOf(q); i>=0; i=text.indexOf(q,i+q.length)) {
          if (i+q.length>node.length) continue
          const range = document.createRange()
          range.setStart(node,i)
          range.setEnd(node,i+q.length)
          hits.push({el:node.parentElement,range})
        }
      }
      // The keyword may be in the Markdown syntax or in a widget's source only.
      if (hits.length===start) hits.push({el:message})
    }
    if (!hits.length) return
    by('find-term').textContent = term
    by('find-prev').disabled = by('find-next').disabled = hits.length<2
    bar.hidden = false
    go(0)
  }
  by('find-prev').onclick = () => go(cursor-1)
  by('find-next').onclick = () => go(cursor+1)
  by('find-close').onclick = close
  by('query').addEventListener('input',close)
  document.addEventListener('keydown',e=>{
    if (e.key==='Escape' && !document.querySelector('dialog[open]')) close()
  })
  return {remember,resume,find,close}
}
