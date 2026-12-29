// Render the actual guide examples, then exercise the editor and standalone SVG downloads.
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const {execFileSync}=require('node:child_process')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {pathToFileURL}=require('node:url')

const invalid={
  'dual-line':'A: 1, 2', donut:'A: 0', 'grouped-bar':'A: 1', waterfall:'A: 2',
  funnel:'A: 1\nB: 2', bubble:'A: 1, 2, 0', dumbbell:'A: 1, NaN',
  'stacked-area':'A: 1, 2, 3\nB: 2, -1, 5', treemap:'A: -3', bullet:'A: 1, -1',
  band:'A: 2, 1, 3\nB: 1, 2, 3', boxplot:'A: 1, 2, 4, 3, 5'
}
const guide=fs.readFileSync(path.join(__dirname,'../references/components.md'),'utf8')
const blocks=Object.keys(invalid).map(id=>{
  const lang='sketch-'+id, fence='```'+lang+'\n'
  const start=guide.indexOf(fence)
  assert.ok(start>=0,lang)
  const md=guide.slice(start,guide.indexOf('\n```',start)+4)
  const row=md.split('\n').find(s=>/^[^:]+:\s*\d/.test(s))
  const next=row.replace(/(:\s*)(\d+)/,(_,sep,v)=>sep+(Number(v)+.5))
  return {lang,md,edited:md.replace(row,next),bad:fence+invalid[id]+'\n```'}
})
const body=key=>blocks.map(b=>b[key]).join('\n\n')

;(async()=>{
  const browser=await chromium.launch({executablePath:process.env.BROWSER,chromiumSandbox:true})
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'crisp-data-'))
  try {
    const p=await browser.newPage({offline:true})
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    p.on('console',e=>{if(e.type()==='error')errors.push(e.text())})
    p.on('request',r=>{if(!r.url().startsWith('file:'))errors.push(r.url())})
    p.setDefaultTimeout(4000)
    async function render(input) {
      const file=execFileSync('python3',['-B',path.join(__dirname,'../scripts/render_t3.py')],{
        input,encoding:'utf8',env:{...process.env,TMPDIR:tmp}
      }).trim()
      await p.goto(pathToFileURL(file).href)
    }
    async function download(button,ext) {
      const [file]=await Promise.all([p.waitForEvent('download'),button.click()])
      assert.equal(path.extname(file.suggestedFilename()),ext)
      return fs.readFileSync(await file.path(),'utf8')
    }
    await render(body('md'))
    assert.equal(await p.locator('pre,.cs-chart-error').count(),0)
    assert.equal(await p.locator('.cs-data-chart svg').count(),12)
    for (const width of [320,390,728,1280]) {
      await p.setViewportSize({width,height:930})
      await p.emulateMedia({colorScheme:width===320||width===1280?'dark':'light'})
      assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('html,#read,.widget,.cs-data-chart')]
        .filter(e=>!e.clientHeight||e.scrollWidth>e.clientWidth+1).map(e=>e.className)),[],String(width))
    }
    const button=name=>p.getByRole('button',{name,exact:true})
    await button('编辑').click()
    for (const {lang} of blocks) {
      const card=p.locator('[data-kind="'+lang+'"]')
      await card.locator('.t3-pencil').click()
      const field=p.locator('.t3-chart-row input').nth(1)
      const old=await field.inputValue()
      await field.fill('invalid')
      assert.ok(await button('应用').isDisabled(),lang)
      await button('还原原文').click()
      assert.equal(await field.inputValue(),old)
      await field.fill(String(Number(old)+.5))
      await button('应用').click()
      const point=card.locator('svg g[tabindex]').first()
      await point.focus()
      assert.equal(await card.locator('output').textContent(),await point.getAttribute('aria-label'))
      const svg=await download(card.getByRole('button',{name:'导出 SVG'}),'.svg')
      assert.doesNotMatch(svg,/NaN|Infinity|var\(/)
      assert.ok(await p.evaluate(async xml=>{
        const doc=new DOMParser().parseFromString(xml,'image/svg+xml')
        if (doc.querySelector('parsererror')||!doc.querySelector('svg g[role=img]')) return false
        const image=new Image()
        image.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(xml)
        await image.decode()
        return image.naturalWidth>0 && image.naturalHeight>0
      },svg),lang)
    }
    assert.equal(await download(button('保存 Markdown'),'.md'),body('edited'))
    for (const _ of blocks) await button('撤销').click()
    assert.equal(await download(button('保存 Markdown'),'.md'),body('md'))
    await render(body('bad'))
    assert.equal(await p.locator('#read pre').count(),12)
    assert.equal(await p.locator('.cs-data-chart').count(),0)
    assert.deepEqual(errors,[])
    console.log('12 data charts passed: widths, editing, SVG and Markdown downloads, undo and invalid inputs.')
  } finally {
    await browser.close()
    fs.rmSync(tmp,{recursive:true,force:true})
  }
})().catch(e=>{console.error(e);process.exitCode=1})
