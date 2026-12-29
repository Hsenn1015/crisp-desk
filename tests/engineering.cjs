// Play the bundled incident review through the standalone T3 renderer.
const assert=require('node:assert/strict')
const {execFileSync}=require('node:child_process')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {pathToFileURL}=require('node:url')
const {chromium}=require('playwright-core')

const markdown=fs.readFileSync(path.join(__dirname,'../examples/工程复盘.md'),'utf8')
const invalid={
  trace:'gateway | 0 | 0 | 25 | OK\nchild | 1 | 5 | -8 | RETRY',
  boxplot:'mode: samples\n检索 | 14, 31, NaN, 51, 80',
  loadcurve:'100 | 20 | 41 | 1\n250 | 90 | 45 | 0.1',
  postmortem:'14:16 | 520 | 95 | 0.4 | 50\n14:14 | 485 | 90 | 0.2 | 55',
  combo:'Q1 | 2 | 3 | 4 | -\nQ2 | 8 | 9 | bad | 5'
}
const kinds=Object.keys(invalid)
;(async()=>{
  const browser=await chromium.launch({executablePath:process.env.BROWSER,chromiumSandbox:true})
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'crisp-eng-'))
  try {
    const p=await browser.newPage({offline:true})
    p.setDefaultTimeout(4000)
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    p.on('console',e=>{if(e.type()==='error')errors.push(e.text())})
    p.on('request',r=>{if(!r.url().startsWith('file:'))errors.push(r.url())})
    const button=name=>p.getByRole('button',{name,exact:true})
    const card=kind=>p.locator('[data-kind="sketch-'+kind+'"]')
    async function render(input) {
      const file=execFileSync('python3',['-B',path.join(__dirname,'../scripts/render_t3.py')],{
        input,encoding:'utf8',env:{...process.env,TMPDIR:tmp}
      }).trim()
      await p.goto(pathToFileURL(file).href)
    }
    async function save(button,ext) {
      const [file]=await Promise.all([p.waitForEvent('download'),button.click()])
      assert.equal(path.extname(file.suggestedFilename()),ext)
      return fs.readFileSync(await file.path(),'utf8')
    }
    await render(markdown)
    assert.equal(await p.locator('pre,.cs-chart-error').count(),0)
    assert.equal(await p.locator('.cs-data-chart.cs-engineering svg').count(),5)
    for (const width of [320,390,728,1280]) {
      await p.setViewportSize({width,height:920})
      const scroll=card('loadcurve').locator('.cs-data-scroll')
      const overflow=await scroll.evaluate(e=>e.scrollWidth>e.clientWidth+1)
      const tick=scroll.locator('svg text').filter({hasText:/^0ms$/})
      assert.ok(await tick.evaluate(el=>parseFloat(getComputedStyle(el).fontSize)*el.getScreenCTM().a)>=12.5)
      assert.equal(overflow,width<640)
      await card('loadcurve').locator('output').filter({hasText:overflow?/左右滑动/:/Tab/}).waitFor()
      if (width>=728) assert.ok(await p.locator('.cs-engineering .cs-data-scroll').evaluateAll(nodes=>
        nodes.every(n=>n.scrollWidth<=n.clientWidth+1 && n.clientWidth>=document.querySelector('#read').clientWidth-36)))
      await p.emulateMedia({colorScheme:width===320||width===1280?'dark':'light'})
      assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('html,#read,.widget,.cs-engineering')]
        .filter(e=>!e.clientHeight||e.scrollWidth>e.clientWidth+1).map(e=>e.className)),[],String(width))
    }
    assert.match(await card('trace').locator('output').textContent(),/SLOW.*24ms.*109ms.*85ms.*45\.7%/)
    assert.match(await card('postmortem').locator('output').textContent(),/14:15.*1,?490.*22\.4/)
    assert.match(await card('loadcurve').locator('.cs-engineering svg').textContent(),/SLA/)
    assert.match(await card('postmortem').locator('.cs-engineering svg').textContent(),/发布.*告警.*回滚.*恢复/)
    const stats=card('boxplot').locator('svg g[tabindex]').first()
    await stats.focus()
    assert.equal(await stats.locator('circle').count(),15)
    assert.match(await card('boxplot').locator('output').textContent(),
      /检索服务.*Q1 56\.5.*P50 68.*Q3 81\.5.*P95 111\.6.*n=15/)
    await button('编辑').click()
    let expected=markdown
    for (const kind of kinds) {
      const chart=card(kind)
      const points=chart.locator('svg g[tabindex]')
      await points.first().hover()
      assert.equal(await chart.locator('output').textContent(),await points.first().getAttribute('aria-label'))
      await points.last().focus()
      assert.equal(await chart.locator('output').textContent(),await points.last().getAttribute('aria-label'))
      if (kind==='loadcurve') assert.match(await chart.locator('output').textContent(),/1100 QPS.*824.*9\.1%.*超出 SLA/)
      if (kind==='postmortem') assert.match(await chart.locator('output').textContent(),/14:30.*475.*88.*0\.1/)
      if (kind==='combo') assert.match(await chart.locator('output').textContent(),/26Q4.*合计 186万元.*\+18\.5%/)
      const xml=await save(chart.getByRole('button',{name:'导出 SVG'}),'.svg')
      assert.doesNotMatch(xml,/NaN|Infinity|var\(/)
      assert.ok(await p.evaluate(async xml=>{
        const doc=new DOMParser().parseFromString(xml,'image/svg+xml')
        if (doc.querySelector('parsererror')||!doc.querySelector('svg g[aria-label]')) return false
        const img=new Image()
        img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(xml)
        await img.decode()
        return img.naturalWidth>0 && img.naturalHeight>0
      },xml),kind)
      await chart.locator('.t3-pencil').click()
      const row=p.locator('.t3-chart-row').first()
      const field=row.locator('input').nth(kind==='trace'?3:1)
      const old=await field.inputValue()
      await field.fill('')
      assert.ok(await button('应用').isDisabled(),kind)
      await button('还原原文').click()
      assert.equal(await field.inputValue(),old)
      const next=kind==='postmortem'?old+'核验':old.replace(/^\d+/,v=>String(Number(v)+1))
      assert.notEqual(old,next,kind)
      await field.fill(next)
      await button('应用').click()
      const fence='```sketch-'+kind+'\n', start=expected.indexOf(fence)+fence.length
      const index=expected.indexOf(old,expected.indexOf('|',start))
      assert.ok(index>=start && index<expected.indexOf('\n```',start),kind)
      expected=expected.slice(0,index)+next+expected.slice(index+old.length)
    }
    assert.equal(await save(button('保存 Markdown'),'.md'),expected)
    for (const _ of kinds) await button('撤销').click()
    assert.equal(await save(button('保存 Markdown'),'.md'),markdown)
    await render(kinds.map(k=>'```sketch-'+k+'\n'+invalid[k]+'\n```').join('\n\n'))
    assert.equal(await p.locator('#read pre').count(),5)
    assert.equal(await p.locator('.cs-engineering').count(),0)
    assert.deepEqual(errors,[])
    console.log('Engineering charts: timeline, samples, SLA, incident, combo, SVG, editing and source fallbacks passed.')
  } finally {
    await browser.close()
    fs.rmSync(tmp,{recursive:true,force:true})
  }
})().catch(e=>{console.error(e);process.exitCode=1})
