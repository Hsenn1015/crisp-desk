// Replay common chart formatting mistakes through the shared reader and T3 editor.
const assert=require('node:assert/strict')
const {execFileSync}=require('node:child_process')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {pathToFileURL}=require('node:url')
const {chromium}=require('playwright-core')

const fence=(name,body)=>'```sketch-'+name+'\n'+body+'\n```'
const steps='100 | 2 | 7 | 0.1\n300 | 5 | 20 | 1'
const load=zones=>fence('loadcurve','zones: '+zones+'\n'+steps)
const samples=fence('boxplot','mode: samples\nunit: ms\n甲: 1, 2, 3\n乙： 4，6，8')
const invalid=[
  load('250,150'),load('310'),load('150,310'),
  fence('loadcurve','100 | 9 | 7 | 0.1\n300 | 5 | 20 | 1'),
  fence('boxplot','甲: 1, 2, 3'),fence('boxplot','mode: samples\n乙：4,,8')
]
const code='zones: 200\n甲: 1, 2, 3'
const markdown=[load('200'),samples,...invalid,'```text\n'+code+'\n```'].join('\n\n')

;(async()=>{
  const browser=await chromium.launch({executablePath:process.env.BROWSER,chromiumSandbox:true})
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'crisp-repair-'))
  try {
    const file=execFileSync('python3',['-B',path.join(__dirname,'../scripts/render_t3.py')],{
      input:markdown,encoding:'utf8',env:{...process.env,TMPDIR:tmp}
    }).trim()
    const p=await browser.newPage({offline:true})
    p.setDefaultTimeout(4000)
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    await p.goto(pathToFileURL(file).href)
    const loadchart=p.locator('.widget[data-kind="sketch-loadcurve"]')
    const box=p.locator('.widget[data-kind="sketch-boxplot"]')
    assert.equal(await p.locator('#read .cs-engineering svg').count(),2)
    assert.doesNotMatch(await loadchart.locator('.cs-engineering svg').textContent(),/健康区|预警区|过载区/)
    // The reference lies midway between the two observations, independent of screen size.
    assert.ok(await loadchart.locator('.cs-engineering svg').evaluate(svg=>{
      const dots=[...svg.querySelectorAll('g[tabindex]')].map(g=>g.querySelector('circle').cx.baseVal.value)
      const middle=(dots[0]+dots[1])/2
      return [...svg.querySelectorAll('path,line')].some(el=>{
        const b=el.getBBox()
        return b.width===0 && b.height>100 && Math.abs(b.x-middle)<1
      })
    }))
    await loadchart.locator('svg g[tabindex]').last().focus()
    assert.match(await loadchart.locator('output').textContent(),/300 QPS.*P50.*5 ms.*P99.*20 ms.*1%/)
    await box.locator('svg g[tabindex]').last().focus()
    assert.match(await box.locator('output').textContent(),/乙.*P50 6ms.*P95 7\.8ms.*n=3/)

    const failed=p.locator('#read details.cs-invalid')
    assert.deepEqual(await failed.locator(':scope > pre').allTextContents(),invalid)
    for (const [i,source] of invalid.entries()) {
      const item=failed.nth(i)
      const summary=await item.locator('summary').textContent()
      assert.match(summary,source.includes('loadcurve')?/loadcurve|压测/:/boxplot|箱线/)
      assert.ok(await item.locator('pre').isHidden())
    }
    await failed.first().locator('summary').click()
    assert.ok(await failed.first().locator('pre').isVisible())
    assert.equal(await p.locator('#read > pre').textContent(),code)

    const button=name=>p.getByRole('button',{name,exact:true})
    async function save() {
      const [download]=await Promise.all([p.waitForEvent('download'),button('保存 Markdown').click()])
      return fs.readFileSync(await download.path(),'utf8')
    }
    await button('编辑').click()
    await box.locator('.t3-pencil').click()
    const rows=p.locator('.t3-chart-row')
    assert.equal(await rows.count(),2)
    await rows.first().locator('input').nth(1).fill('1, 2, 5')
    await rows.last().locator('input').nth(1).fill('4，，8')
    assert.ok(await button('应用').isDisabled())
    await rows.last().locator('input').nth(1).fill('4，7，8')
    await button('应用').click()
    assert.equal(await save(),markdown.replace('甲: 1, 2, 3','甲: 1, 2, 5').replace('乙： 4，6，8','乙： 4，7，8'))
    await button('撤销').click()
    assert.equal(await save(),markdown)
    assert.deepEqual(errors,[])
    console.log('Single reference, sample delimiters, edit round trip and invalid chart disclosure passed.')
  } finally {
    await browser.close()
    fs.rmSync(tmp,{recursive:true,force:true})
  }
})().catch(e=>{console.error(e);process.exitCode=1})
