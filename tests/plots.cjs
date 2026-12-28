const {chromium} = require('playwright-core')
const {execFileSync} = require('node:child_process')
const assert = require('node:assert/strict')
const examples = require('./preview-plugin.json').items.filter(i=>/^sketch-(heatmap|quadrant|gantt|mindmap|cycle)$/.test(i.lang))
const fence = (lang,s) => '\x60\x60\x60'+lang+'\n'+s+'\n\x60\x60\x60'
const body = examples.map(i=>fence(i.lang,i.source)).join('\n\n')
const html = execFileSync('python3',['-B','-c','from scripts.publish import page;import sys;print(page([dict(body=sys.stdin.read(),kind="report",date="2026-01-01")]))'],{input:body,maxBuffer:3e6})
;(async()=>{
  const browser = await chromium.launch({executablePath:process.env.BROWSER})
  try {
    const p = await browser.newPage({hasTouch:true,offline:true,colorScheme:'light'})
    const errors=[]
    p.on('request',r=>errors.push(r.url()))
    p.on('pageerror',e=>errors.push(e.message))
    p.on('console',e=>{if(e.type()==='error')errors.push(e.text())})
    await p.setContent(html.toString())
    const count=async(s,n)=>assert.equal(await p.locator(s).count(),n,s)
    await count('#read pre',0)
    await count('.widget',5)
    await count('.sketch-heatmap-grid i',70)
    await count('.mm-node',9)
    await count('.cyc-node',4)
    await count('.sk-pt',5)
    await count('.cs-gt-bar',3)
    await count('.cs-gt-milestone.is-done',1)
    assert.equal(await p.textContent('.cs-gt-stat-val'),'81%')
    assert.equal(await p.textContent('.sketch-heatmap-stat-val.is-blue'),'92.9%')
    await p.tap('.sketch-heatmap-grid .hm-4 >> nth=0')
    assert.match(await p.textContent('.sketch-heatmap-hover'),/第 11 天.*里程碑/)
    const widths=async()=>{
      for (const width of [320,360,375,482,640,740,741,900,1250]) {
        await p.setViewportSize({width,height:850})
        await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
        assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('#read,#sheet,.widget,.cs-plot')].filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.className)),[],String(width))
      }
    }
    await widths()
    await p.tap('#theme')
    await p.tap('#source')
    assert.equal(await p.textContent('#read pre'),body)
    const draw=items=>p.evaluate(items=>{messages[0].body=items;read(0)},items.map(([k,s])=>fence('sketch-'+k,s)).join('\n'))
    await draw([
      ['cycle','中心：实验\n一\n二\n三\n四\n五\n六'],
      ['heatmap','色系：蓝\n列数：4\n数据：0 4 3 0'],
      ['quadrant','<img src=x>: 12.5, 55 #225522 *'],
      ['gantt','style: blueprint\ncols: A, B, C\n检查 | 2..3 | 30% | mint'],
      ['mindmap','中心\n  <script>bad()</script>\n    内容']
    ])
    await count('.cyc-node',6)
    await count('.cs-gt-bar-fill',1)
    await count('.sketch-heatmap.is-blue .hm-4[data-idx]',1)
    await count('#read :is(pre,script,img,[onerror])',0)
    assert.equal(await p.textContent('.cs-gt-stat-val'),'30%')
    assert.equal(await p.textContent('.sketch-heatmap-stat-val.is-blue'),'50.0%')
    assert.match(await p.textContent('.mm-branch'),/<script>/)
    await widths()
    const invalid=[['heatmap','数据：0 2 8'],['quadrant','A: 101,23'],['gantt','A | 3..2'],['gantt','B | foo'],['cycle','a\nb'],['mindmap','中心\n分支']]
    await draw(invalid)
    await count('.widget',0)
    await count('#read pre',invalid.length)
    assert.deepEqual(errors,[])
    console.log('Five plots passed with original and custom data, touch, nine widths, dark mode, CSP and malformed inputs.')
  } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)})
