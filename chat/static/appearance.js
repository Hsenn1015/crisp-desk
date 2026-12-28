'use strict'

function setupAppearance({by,desk,narrow,scroll,nearEnd,last,notify}) {
  const panel = by('appearance-panel'), divider = by('divider'), toggle = by('sidebar-toggle')
  const key = 'crispdesk.appearance.1'
  const dark = matchMedia('(prefers-color-scheme: dark)')
  const defaults = {theme:'light',density:'regular',style:'classic',width:1040,margin:14,
    font:narrow.matches?14:15,line:1.65,bubble:narrow.matches?95:80,previews:true,sidebar:316,collapsed:false}
  let prefs = {...defaults}, warned = false
  try { Object.assign(prefs,JSON.parse(localStorage.getItem(key))) } catch {}
  const ranges = {width:'px',margin:'px',bubble:'%',font:'px',line:''}
  function save() {
    try { localStorage.setItem(key,JSON.stringify(prefs)) }
    catch {
      if (!warned) notify('浏览器限制了存储，本次外观仅临时生效')
      warned = true
    }
  }

  // Preserve the paragraph currently in view as text reflows, even in one long report.
  function reflow(change) {
    if (nearEnd()) { change(); last(); return }
    const top = scroll.getBoundingClientRect().top
    const anchor = [...by('read').querySelectorAll('.bubble>*,.user,.date')].find(el=>el.getBoundingClientRect().bottom>top)
    const y = anchor?.getBoundingClientRect().top
    change()
    if (anchor) scroll.scrollTop += anchor.getBoundingClientRect().top - y
  }
  function theme() {
    const night = prefs.theme==='dark' || (prefs.theme==='auto' && dark.matches)
    document.body.classList.toggle('theme-dark',night)
    document.body.classList.toggle('theme-light',!night)
    document.querySelector('meta[name="theme-color"]').content = night?'#191d24':'#ffffff'
  }
  function sidebar() {
    prefs.sidebar = Math.max(248,Math.min(440,Number(prefs.sidebar)||316))
    desk.style.setProperty('--sidebar',prefs.sidebar+'px')
    desk.classList.toggle('collapsed',!!prefs.collapsed)
    toggle.setAttribute('aria-expanded',String(!prefs.collapsed))
    toggle.title = prefs.collapsed?'展开侧栏':'收起侧栏'
    toggle.setAttribute('aria-label',toggle.title)
    divider.setAttribute('aria-valuemin',248)
    divider.setAttribute('aria-valuemax',440)
    divider.setAttribute('aria-valuenow',prefs.sidebar)
  }
  function apply() {
    theme()
    sidebar()
    desk.dataset.density = prefs.density
    desk.dataset.reply = prefs.style
    desk.classList.toggle('no-previews',!prefs.previews)
    by('previews').checked = prefs.previews
    for (const b of panel.querySelectorAll('button[data-value]'))
      b.setAttribute('aria-pressed',b.dataset.value === prefs[b.parentElement.dataset.option])
    for (const b of by('width-preset').children)
      b.setAttribute('aria-pressed',b.dataset.width===String(prefs.width))
    for (const [name,unit] of Object.entries(ranges)) {
      const input = by(name+'-size')
      const full = name==='width' && prefs.width==='full'
      input.value = full ? input.max : prefs[name]
      const position = (input.valueAsNumber-input.min)/(input.max-input.min)
      input.style.setProperty('--position',position*100+'%')
      const value = full ? '铺满' : input.value+unit
      panel.querySelector('output[for="'+input.id+'"]').textContent = value
      desk.style.setProperty('--chat-'+name,full?'100%':value)
    }
  }
  function change(field,value) {
    prefs[field] = value
    reflow(apply)
    save()
  }
  for (const b of panel.querySelectorAll('button[data-value]'))
    b.onclick = () => change(b.parentElement.dataset.option,b.dataset.value)
  for (const b of by('width-preset').children)
    b.onclick = () => change('width',b.dataset.width==='full'?'full':Number(b.dataset.width))
  for (const name of Object.keys(ranges))
    by(name+'-size').oninput = e => change(name,e.target.valueAsNumber)
  by('previews').onchange = e => change('previews',e.target.checked)
  by('reset-appearance').onclick = () => { prefs={...defaults}; reflow(apply); save() }
  by('appearance').onclick = () => panel.showModal()
  panel.querySelector('.dialog-head button').onclick = () => panel.close()
  panel.onclick = e => {
    if (e.target !== panel) return
    const r = panel.getBoundingClientRect()
    if (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) panel.close()
  }
  toggle.onclick = () => change('collapsed',!prefs.collapsed)
  divider.ondblclick = () => change('sidebar',defaults.sidebar)
  divider.onkeydown = e => {
    if (e.key==='ArrowLeft' || e.key==='ArrowRight') {
      e.preventDefault()
      change('sidebar',prefs.sidebar+(e.key==='ArrowLeft'?-12:12))
    }
  }
  divider.onpointerdown = e => {
    if (e.button!==0) return
    divider.setPointerCapture(e.pointerId)
    desk.classList.add('resizing')
  }
  divider.onpointermove = e => {
    if (!divider.hasPointerCapture(e.pointerId)) return
    const size = Math.min(e.clientX-by('sidebar').getBoundingClientRect().left,desk.clientWidth*.42)
    prefs.sidebar = Math.round(size)
    reflow(sidebar)
  }
  divider.onlostpointercapture = () => { desk.classList.remove('resizing'); save() }
  dark.addEventListener('change',theme)
  apply()
}
