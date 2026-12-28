const {inbox, messages} = JSON.parse(el('data').textContent)
const desk = el('app')
const narrow = matchMedia('(max-width: 740px)')
const icon = (node, name) => node.insertAdjacentHTML('afterbegin', buildTimelineIconSvg(name))
const title = m => m.body.trim().split('\n')[0].replace(/^#+\s*/, '').slice(0, 96)
const kind = m => m.kind === 'report' ? '报告' : '消息'
const time = new Intl.DateTimeFormat('zh-CN', {
  month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false
})
function label(node,m) {
  node.style.setProperty('--a',colorTokenToCss(m.kind === 'report' ? 'mint' : 'blue'))
  icon(node,m.kind === 'report' ? 'book' : 'active')
  node.createEl('b',{text:'Hermes'})
  node.createSpan({text:kind(m)})
  const date = new Date(m.date)
  node.createEl('time',{text:time.format(date),attr:{datetime:m.date,title:date.toLocaleString()}})
}
let current = 0
function read(index, raw=false) {
  current = index
  const m = messages[index]
  const page = el('read')
  page.empty()
  desk.classList.remove('list')
  el('letters').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-current',i===index))
  el('card').setAttribute('aria-pressed',!raw)
  el('source').setAttribute('aria-pressed',raw)
  document.title = title(m)+' · Crisp Desk'
  label(page.createDiv({cls:'author'}),m)
  if(raw) page.createEl('pre',{text:m.body})
  else renderMessage(m.body,page)
  el('sheet').scrollTop=0
}
function setDark(on) {
  document.body.className = on ? 'theme-dark' : 'theme-light'
  el('theme').setAttribute('aria-pressed',on)
}
desk.classList.toggle('solo',!inbox)
desk.classList.toggle('narrow',narrow.matches)
narrow.addEventListener('change',()=>desk.classList.toggle('narrow',narrow.matches))
setDark(matchMedia('(prefers-color-scheme: dark)').matches)
el('theme').onclick=()=>setDark(!document.body.classList.contains('theme-dark'))
el('back').onclick=()=>desk.classList.add('list')
el('card').onclick=()=>read(current)
el('source').onclick=()=>read(current,true)
el('download').onclick=()=>{
  const m = messages[current]
  const a = document.createElement('a')
  a.href=URL.createObjectURL(new Blob([m.body],{type:'text/markdown;charset=utf-8'}))
  a.download='Hermes-'+title(m).replace(/[^\p{L}\p{N} ._-]/gu,'').slice(0,48)+'.md'
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
if(inbox) {
  icon(document.querySelector('.logo'),'book')
  el('count').textContent = '收件箱 · '+messages.length
  messages.forEach((m,i)=>{
    const b=el('letters').createEl('button',{cls:'letter'})
    label(b.createDiv({cls:'row'}),m)
    b.createEl('strong',{text:title(m)})
    const line=m.body.trim().split('\n').slice(1).find(s=>s.trim()&&!s.startsWith('#'))
    if(line && !line.startsWith('```')) b.createEl('small',{text:line.replace(/\*\*/g,'').slice(0,90)})
    b.onclick=()=>read(i)
  })
}
if(messages.length) read(0)
else {
  document.querySelector('header').hidden=true
  el('read').createEl('h1',{text:'等待 Hermes 的第一条消息'})
  el('read').createEl('p',{text:'在 Hermes 中发送下面这句话，然后重新同步收件箱。'})
  el('read').createEl('pre',{text:'/crisp-desk 请用时间线整理今天的安排'})
}
desk.classList.toggle('list',inbox && narrow.matches && messages.length>0)
desk.hidden=false
