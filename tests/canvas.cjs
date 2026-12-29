const {chromium} = require('playwright-core')
const assert = require('node:assert/strict'), fs = require('node:fs')
const example = require('./preview-plugin.json').items.find(x=>x.lang==='sketch-canvas').source
const modules = ['travel','charts','blocks','cards','canvas','data-charts','engineering']
const read = ext=>name=>fs.readFileSync(__dirname+'/../assets/'+name+'.'+ext,'utf8')
const css = ['theme',...modules].map(read('css')).join('\n')
const js = ['widgets',...modules,'reader'].map(read('js')).join('\n')
const board = `高度：300
背景：grid
边框：隐藏
@zone x=10 y=10 h=250 w=320 title="测试区域"
@item id=src x=40 y=52 w=250 lang=sketch-details scale=1.1
title: 展开详情
body: 卡片展开后，连线的起点应该跟随卡片底边移动。
@item id=dest x=420 y=80 w=260 lang=sketch-bar
阅读: 20
出行: 35
@arrow from=src to=dest text="下一步"
@label style=pin num=2 x=415 y=23 text="<img src=x onerror=alert(1)>"
@shape kind=rect x=344 y=34 w=65 h=35
@shape kind=ellipse x=25 y=220 w=45 h=29
@shape kind=arrow x=170 y=240 w=-70 h=0
@stroke tool=marker width=14 pts="213,210 222,220 299,208"`
;(async()=>{
  const browser = await chromium.launch({executablePath:process.env.BROWSER})
  try {
    const page = await browser.newPage()
    const failures = []
    page.setDefaultTimeout(2500)
    page.on('pageerror',e=>failures.push(e.message))
    page.on('request',r=>{if (!r.url().startsWith('data:')) failures.push(r.url())})
    await page.setContent('<iframe sandbox="allow-same-origin" width="340" height="600"></iframe>')
    await page.addScriptTag({content:js})
    await page.evaluate(({css,example,board})=>{
      const doc = document.querySelector('iframe').contentDocument
      doc.head.appendChild(doc.createElement('style')).textContent = css
      doc.body.className = 'theme-dark narrow'
      const article = document.createElement('article')
      article.id = 'read'
      const fence = s=>'\x60\x60\x60sketch-canvas\n'+s+'\n\x60\x60\x60'
      renderMessage([board,example,'@item lang=sketch-row','@item lang=sketch-canvas','@item x=1e40','@stroke pts="1,2 2,Infinity"','@arrow from=x to=y'].map(fence).join('\n'),article)
      doc.body.append(article)
    },{css,board,example})
    const frame = page.frameLocator('iframe')
    const root = frame.locator('.cs-canvas-root').first()
    const line = root.locator('.cs-canvas-draw-svg>path').first()
    await root.locator('output').getByText('85%').waitFor()
    assert.equal(await frame.locator('.cs-cv-item').count(),5)
    assert.equal(await frame.locator('pre').count(),5)
    assert.equal(await root.locator('img').count(),0)
    assert.equal(await root.locator('.cs-canvas-draw-svg>:is(rect,ellipse,path)').count(),5)
    const d = await line.getAttribute('d')
    await root.locator('summary').click()
    await page.waitForFunction(d=>document.querySelector('iframe').contentDocument.querySelector('.cs-canvas-draw-svg>path').getAttribute('d')!==d,d)
    await root.getByText('适宽').click()
    assert.equal(await root.locator('.cv-view').evaluate(v=>v.scrollWidth<=v.clientWidth),true)
    await root.getByText('原大').click()
    await root.getByText('+',{exact:true}).click()
    assert.equal(await root.locator('output').textContent(),'125%')
    await root.getByText('−').click()
    assert.equal(await root.locator('output').textContent(),'100%')
    assert.equal(await frame.locator('body').evaluate(n=>n.scrollWidth<=n.clientWidth),true)
    await page.emulateMedia({media:'print'})
    assert.equal(await root.locator('.cv-tools').isVisible(),false)
    assert.equal(await root.locator('.cv-paper').evaluate(n=>n.offsetWidth<=620),true)
    assert.deepEqual(failures,[])
    console.log('Canvas gallery iframe, plugin example, zoom, live arrows, print and malformed input passed')
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)})
