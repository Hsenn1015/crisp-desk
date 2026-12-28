// Usage: BROWSER=/path/to/chromium node preview-plugin.cjs /path/to/obsidian-crisp-sketch
const fs = require('node:fs')
const path = require('node:path')
const {chromium} = require('playwright-core')
const read = file => fs.readFileSync(path.join(process.argv[2], file), 'utf8')
const css = `
*, *::before, *::after { box-sizing: border-box }
body { margin: 0; --font-text: var(--font-text-theme); --font-interface: var(--font-interface-theme);
  --font-monospace: var(--font-monospace-theme); font: var(--font-text-size)/var(--line-height-normal) var(--font-text);
  background: var(--background-primary); color: var(--text-normal); }
.markdown-rendered { display: flow-root }

.callout-title { display: flex }
.callout-icon { display: flex; align-items: center }
.task-list-item { list-style: none }
.task-list-item-checkbox { margin: 0 8px 0 calc(-1 * var(--list-indent)); vertical-align: middle }
ul, ol { padding-inline-start: var(--list-indent) }
p, ul, ol { margin-block: var(--p-spacing) }
table { border-collapse: collapse }
.cs-static { display: inline-block; font: inherit; text-align: center }
${read('theme/theme.css')}
${read('plugin/styles.css')}
/* Local Style Settings used for component comparison. */
body { --font-text-size:12.5px; --line-height-normal:1.49; --cs-radius:8px }
.markdown-rendered > :is(.cs-block-host,.sketch-row-host,.cs-canvas-root) { margin-inline: auto }
.markdown-rendered { container-type: inline-size }
.cs-canvas-root { zoom: min(1, tan(atan2(100cqi, 960px))) }
.cs-block-host:has(> .sketch-map) { width: calc(100% - 24px) }
.cs-map-pin { transform: translate(-50%, -50%) }
.cs-map-pin .cs-map-pin-lbl { position: absolute; right: calc(100% + 5px); top: 1px }
.cs-map-pin.is-west .cs-map-pin-lbl { left: calc(100% + 5px); right: auto }
.markdown-rendered * { transition: none !important; animation: none !important; cursor: default !important; }
`
async function render(script) {
  const processors = new Map()
  class Stub { register() {} }
  class Plugin {
    app = {workspace: {on() {}}}
    loadData() {}
    addCommand() {}
    registerEvent() {}
    addSettingTab() {}
    registerEditorSuggest() {}
    registerMarkdownCodeBlockProcessor(lang, fn) { processors.set(lang, fn) }
  }
  Object.assign(HTMLElement.prototype, {
    empty() { this.replaceChildren() },
    setText(text) { this.textContent = text },
    appendText(text) { this.append(text) },
    addClass(...classes) { this.classList.add(...classes) },
    createDiv(opts) { return this.createEl('div', opts) },
    createSpan(opts) { return this.createEl('span', opts) },
    createEl(tag, opts = {}) {
      const el = document.createElement(tag)
      if (typeof opts === 'string') opts = {cls: opts}
      if (opts.cls) el.className = opts.cls
      if (opts.text != null) el.textContent = opts.text
      for (const [name, value] of Object.entries(opts.attr || {})) el.setAttribute(name, value)
      this.append(el)
      return el
    }
  })
  // The built-in sketch-text sample uses only a heading, bold text, and two unchecked tasks.
  const MarkdownRenderer = {async render(app, text, root) {
    for (const para of text.split('\n\n')) {
      if (para.startsWith('### ')) root.createEl('h3', {text:para.slice(4)})
      else if (para.startsWith('- [ ] ')) {
        const ul = root.createEl('ul', {cls:'contains-task-list'})
        for (const line of para.split('\n')) {
          const item = ul.createEl('li', {cls:'task-list-item',attr:{'data-task':' '}})
          item.createEl('input',{cls:'task-list-item-checkbox', attr:{type:'checkbox',disabled:''}})
          item.append(line.slice(6))
        }
      } else {
        const p = root.createEl('p')
        para.split('**').forEach((t,i) => i%2 ? p.createEl('strong',{text:t}) : p.append(t))
      }
    }
  }}
  function setIcon(el) {
    el.innerHTML = '<svg class="svg-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 17 17 3Q18 2 19 3L21 5Q22 6 21 7L7 21L2 22Z M14 6 18 10"/></svg>'
  }
  const obsidian = {Plugin, PluginSettingTab:Stub, Modal:Stub, EditorSuggest:Stub, MarkdownRenderChild:Stub, MarkdownRenderer, setIcon}
  Date.now = () => 1800000000000
  const {BLOCK_SPECS, DEFAULT_CANVAS_TEMPLATE, serializeSketchRow, PluginClass} = new Function('require','module',script +
    '\nreturn {BLOCK_SPECS, DEFAULT_CANVAS_TEMPLATE, serializeSketchRow, PluginClass:module.exports}')(() => obsidian, {})
  const plugin = new PluginClass()
  plugin.startHtmlEmbedObserver = plugin.bindCardResizeHandle = plugin.bindCardDragAndDrop = plugin.bindCardRemoval = () => {}
  await plugin.onload()
  const unfence = block => block.split('\n').slice(1,-1).join('\n')
  const slots = ['sketch-waffle','sketch-line'].map(lang => ({lang, source:BLOCK_SPECS.find(s=>s.lang===lang).template}))
  const specs = [...BLOCK_SPECS,
    {lang:'sketch-row', name:'并排双栏', group:'layout', template:unfence(serializeSketchRow({cols:2,slots}))},
    {lang:'sketch-canvas', name:'自由画板', group:'layout', template:unfence(DEFAULT_CANVAS_TEMPLATE)}]
  const samples = specs.map(({lang, name:title, template, group}) => {
    const root = document.body.createDiv({cls:'markdown-rendered'})
    const source = lang === 'sketch-map' ? template.replace(/^mode: real\ntiles: google/, 'mode: sketch') : template
    try { processors.get(lang)(source,root,{}) } catch (e) { throw Error(lang+' '+e.stack) }
    return {lang,title,source,group,root}
  })
  await document.fonts.ready
  await new Promise(resolve => requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  return samples.map(({root,...sample}) => {
    const card = root.cloneNode(true)
    card.querySelectorAll(`.cs-card-bar, .cs-row-ctrl, .cs-canvas-controls, .cs-cv-item-bar, .cs-cv-mini-tools,
      .cs-canvas-height-handle, .cs-cv-zone-resize, .cs-cv-resize-w, .cs-cv-resize-corner, .cs-map-foot-ops,
      .cs-map-ctrl-top, .cs-map-zoom-ctrl, .cs-env-close-btn, .cs-pk-reset, .cs-tm-actions, .cs-tm-sound-btn,
      .cs-map-seg, .cs-pol-ctrl-btn, .sketch-vinyl-hint, .cs-env-hint, .cs-gt-foot > span:first-child`).forEach(n => n.remove())
    // Several renderers draw visible marks as buttons, including map pins and Gantt bars.
    for (const btn of card.querySelectorAll('button')) {
      const span = document.createElement('span')
      span.className = 'cs-static '+btn.className
      span.style.cssText = btn.style.cssText
      span.replaceChildren(...btn.childNodes)
      btn.replaceWith(span)
    }
    for (const el of card.querySelectorAll('[title],[tabindex],[draggable],[contenteditable]')) {
      for (const attr of ['title','tabindex','draggable','contenteditable']) el.removeAttribute(attr)
    }
    if (sample.lang === 'sketch-map') {
      const svg = card.querySelector('.cs-map-routes')
      svg.setAttribute('preserveAspectRatio','none')
      const [, , w, h] = svg.getAttribute('viewBox').split(' ').map(Number)
      for (const pin of card.querySelectorAll('.cs-map-pin')) {
        pin.classList.remove('is-compact')
        if (parseFloat(pin.style.left) < w / 2) pin.classList.add('is-west')
        pin.style.left = (100 * parseFloat(pin.style.left) / w)+'%'
        pin.style.top = (100 * parseFloat(pin.style.top) / h)+'%'
      }
    }
    const hint = card.querySelector('.sketch-heatmap-hover')
    if (hint) hint.textContent = hint.textContent.split(' · ')[0]
    card.querySelectorAll('input').forEach(input => input.disabled = true)
    card.firstElementChild.setAttribute('inert','')
    if (card.querySelector('.cs-chart-error, script, button, iframe, [src], [href]') || /\son\w+=/i.test(card.innerHTML)) throw Error('Invalid HTML for '+sample.lang)
    return {...sample,html:card.innerHTML}
  })
}
async function main() {
  const browser = await chromium.launch({executablePath:process.env.BROWSER})
  try {
    const page = await browser.newPage({viewport:{width:960, height:800},offline:true,locale:'zh-CN'})
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.route('**/*', route => {errors.push('External request'); return route.abort()})
    await page.setContent('<!doctype html><html lang="zh-CN"><head><style>'+css+'</style></head><body class="theme-light"></body></html>')
    const items = await page.evaluate(render,read('plugin/main.js'))
    if (items.length !== 39 || new Set(items.map(i=>i.lang)).size !== 39) throw Error('Unexpected component count')
    const sizes = await page.evaluate(items=> {
      document.body.innerHTML = items.map(i=>'<div class="markdown-rendered">'+i.html+'</div>').join('')
      return [...document.body.children].map((el,i) => [items[i].lang,el.firstElementChild.offsetWidth,el.firstElementChild.offsetHeight])
    },items)
    console.table(sizes)
    if (errors.length || sizes.some(([,w,h])=>!w || !h)) throw Error('Render failed '+errors.join(', '))
    fs.writeFileSync(path.join(__dirname,'preview-plugin.json'),JSON.stringify({css,items}))
  } finally { await browser.close() }
}
main().catch(error => { console.error(error); process.exitCode=1 })
