// Run from crisp-desk with playwright-core and BROWSER set to a Chromium executable.
const {chromium} = require('playwright-core')
const {execFileSync} = require('node:child_process')
const {readFileSync,writeFileSync} = require('node:fs')
const {resolve} = require('node:path')
const {pathToFileURL} = require('node:url')
const assert = require('node:assert/strict')
const dir = resolve(process.argv[2])
const fixtures = ['travel','research'].map(name=>[name,readFileSync('references/'+name+'.md','utf8')])
const fence = String.fromCharCode(96).repeat(3)
const extra = [
 ['grid','cols: 2\n- 900 元 | 预计支出 | blue\n- 300 元 | 预留 | mint\n- 2 小时 | 路程 | wheat | 东京至京都\n- 1 天 | 自由活动 | wheat'],
 ['budget','base: CNY\nbudget: 1200\n[ ] 交通 | default | 车票 | 900 CNY'],
 ['vs','left-title: 甲\nleft: 可步行\nright-title: 乙\nright: 可骑行'],
 ['meter','title: 单项评分\nmax: 10\n效率: 8 mint\n稳定: 7 blue'],
 ['radar','title: 对比\nseries: 甲,乙\nmax: 10\n效率: 7,8\n易用: 9,6\n维护: 6,9'],
 ['map','mode: real\n--- D1 | mint\n示例点 | 30, 100 | 测试 | 09:00 | 样例'],
 ['timeline','done | 周一 | 试行\nactive | 周二 | 评估'],
 ['row','cols: 2\n=== sketch-text\n### 建议\n先做**试点**。\n=== sketch-bar\ntitle: 验收\n甲: 2 mint\n乙: 0 blue']
]
fixtures.push(['extra',extra.map(([k,s])=>fence+'sketch-'+k+'\n'+s+'\n'+fence).join('\n\n')])
const bad=[['itinerary','--- D1 | mint\n[ ] 09:00 | 30 分 | 看展 | 旧格式'],['budget','base: CNY\n[ ] 住宿 | mint | 房费 | 505 USD'],['meter','max: 10\n演示: 14'],['row','=== sketch-line\n甲: 8\n=== sketch-html\n<img src=x onerror=alert(1)>'],['table','甲 | 乙\n缺列'],['waffle','unit: %\n甲: 75 blue\n乙: 99 mint']]
fixtures.push(['bad',bad.map(([k,s])=>fence+'sketch-'+k+'\n'+s+'\n'+fence).join('\n\n')])
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.BROWSER})
 try {
  const p=await b.newPage({colorScheme:'light',viewport:{width:1250,height:1060}})
  const errors=[],kinds=new Set()
  p.setDefaultTimeout(2400)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('request',r=>{if(!/^(file|blob|data):/.test(r.url()))errors.push(r.url())})
  const count=async (sel,n)=>assert.equal(await p.locator(sel).count(),n,sel)
  for(const [name,body] of fixtures){
   const html=execFileSync('python3',['-B','-c','from scripts.publish import page;import sys;print(page([dict(kind="report",body=sys.stdin.read(),date="2026-12-27T06:30:00Z")]))'],{input:body})
   const file=resolve(dir,name+'.html')
   writeFileSync(file,html)
   await p.goto(pathToFileURL(file).href)
   assert.deepEqual(errors,[])
   if(name==='bad'){await count('.widget,img',0);await count('#read pre',bad.length);continue}
   assert.deepEqual(await p.locator('#read pre').allTextContents(),[])
   for(const k of await p.locator('.widget').evaluateAll(nodes=>nodes.map(n=>n.dataset.kind))) kinds.add(k)
   for(const width of [1250,375,320,610,741,850]){
    await p.setViewportSize({width,height:width===375?812:1060})
    const overflow=await p.evaluate(()=>[...document.querySelectorAll('header,#sheet,#read,.widget,.desk-column')].filter(x=>x.scrollWidth>x.clientWidth+1).map(x=>x.dataset.kind||x.className||x.id))
    assert.deepEqual(overflow,[],name+' '+width+' '+overflow)
    const cols=await p.locator('.desk-columns').first().evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length)
    if(width===375||width===1250){
     assert.equal(cols,width===375?1:2)
     await p.screenshot({path:resolve(dir,name+'-'+width+'.png')})
    }
   }
   if(name==='extra'){
    assert.doesNotMatch(await p.textContent('.sketch-grid'),/blue|mint/)
    await count('.sketch-grid .is-amber',2)
    assert.match(await p.textContent('.sketch-budget'),/结余 300/)
   }
   if(name==='travel'){
    await count('.trip-cost',4);await count('.sketch-transit',2)
    const budget=await p.textContent('.sketch-budget')
    assert.match(budget,/1,060/);assert.match(budget,/140/)
    await count('.sketch-timeline',2);await count('.sketch-step',8);await count('.sketch-itinerary,.cs-it-tab',0)
    await count('.day-switch button',2);await count('.sketch-step:visible',4)
    assert.equal(await p.innerText('.day-switch [aria-pressed=true]'),'周六')
    await p.getByRole('button',{name:'周日'}).click()
    assert.match(await p.innerText('.day-panel:visible'),/湖岸环线/)
    assert.doesNotMatch(await p.innerText('#read'),/城市展馆/)
    await p.emulateMedia({media:'print'})
    await count('.day-switch:visible',0);await count('.sketch-step:visible',8)
    await p.emulateMedia({media:'screen'})
   }
   if(name==='research'){
    await count('[data-kind="sketch-boxplot"] .cs-data-chart',1)
    await count('.dc-tiles i',70)
    await count('.dc-point',4)
    await p.click('.sketch-details summary')
    await count('details[open]',1)
   }
   await p.click('#theme');await p.click('#source')
   assert.equal(await p.textContent('#read pre'),body)
  }
  assert.deepEqual(errors,[])
  assert.equal(kinds.size,19)
  console.log([...kinds].join(', '), 'verified across six widths and invalid inputs.')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)})
