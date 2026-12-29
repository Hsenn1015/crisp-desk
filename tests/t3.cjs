// Exercise the real export under a script-only sandbox, without a T3 account.
const assert = require('node:assert/strict')
const {execFileSync} = require('node:child_process')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const {chromium} = require('playwright-core')

const root = path.resolve(__dirname, '..')
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'crisp-render-'))
const skill = path.join(tmp,'skills','crisp-t3')
function render(input) {
  const file = execFileSync('python3', ['-B',path.join(skill,'scripts/render_t3.py')], {
    input, encoding:'utf8', cwd:tmp, env:{...process.env, TMPDIR:tmp, HERMES_HOME:tmp}
  }).trim()
  assert.equal(fs.statSync(file).mode & 0o777, 0o600)
  const html = fs.readFileSync(file, 'utf8')
  assert.doesNotMatch(html, /\d[sld]?v(?:h|b|max)\b/i)
  assert.ok(html.length <= 512000)
  return html
}

;(async()=>{
  const browser = await chromium.launch({executablePath:process.env.BROWSER,chromiumSandbox:true})
  try {
    const install = ['-B',path.join(root,'scripts/install_t3.py'),path.dirname(skill)]
    execFileSync('python3',install,{cwd:tmp})
    assert.match(fs.readFileSync(path.join(skill,'SKILL.md'),'utf8'),/^name: crisp-t3$/m)
    assert.throws(()=>execFileSync('python3',install,{cwd:tmp,stdio:'pipe'}),/未覆盖/)
    const trip = render(fs.readFileSync(path.join(skill,'examples/周末试用.md')))
    const reading = render(fs.readFileSync(path.join(skill,'examples/阅读月报.md'),'utf8') +
      '\n</template><script>window.bad=1</script>\n')
    const guide = fs.readFileSync(path.join(skill,'references/components.md'),'utf8').split('## 交互实验')[0]
    const gallery = render(guide)
    const kinds = new Set([...guide.matchAll(/^```(sketch-[\w-]+)$/gm)].map(m=>m[1]))
    const errors = []
    for (const width of [320,390,728,1453]) {
      const p = await browser.newPage({viewport:{width,height:1050},offline:true,hasTouch:width<600})
      p.setDefaultTimeout(3500)
      p.on('pageerror', e=>errors.push(e.message))
      p.on('request', r=>{if (r.url()!=='https://sample.invalid/') errors.push(r.url())})
      await p.route('https://sample.invalid/',r=>r.fulfill({contentType:'text/html',
        body:'<style>body{margin:0}iframe{width:100%;height:1040px;border:0}</style><iframe sandbox="allow-scripts"></iframe>'}))
      await p.goto('https://sample.invalid/')
      const load = async html=>{
        const themed = html.replace('<head>','<head><style id="t3-theme">html{padding:8px}</style>')
        await p.locator('iframe').evaluate((e,src)=>e.srcdoc=src,themed)
        const f = p.frameLocator('iframe')
        await f.locator('#read .widget').first().waitFor()
        assert.equal(await f.locator('pre,.cs-chart-error').count(),0)
        assert.equal(await f.locator('html').evaluate(el=>el.scrollWidth),width)
        assert.deepEqual(await f.locator('#read').evaluate(el=>[el.offsetLeft,el.offsetWidth]),[0,width])
        return f
      }
      const f = await load(trip)
      const press = async locator=>width<600?locator.tap():locator.click()
      await press(f.getByRole('button',{name:'周日'}))
      assert.match(await f.locator('.day-panel.is-current').innerText(),/竹林/)
      await press(f.getByRole('checkbox',{name:'交通卡'}))
      assert.match(await f.locator('.trip-stat').innerText(),/2 \/ 5/)
      await press(f.getByRole('button',{name:'两天餐费 已付'}))
      assert.match(await f.locator('.trip-foot').innerText(),/已付 22,000/)
      await press(f.locator('summary'))
      assert.equal(await f.locator('details[open]').count(),1)
      await p.emulateMedia({colorScheme:'dark'})
      await f.locator('body.theme-dark').waitFor()
      const report = await load(reading)
      await report.locator('[data-kind="sketch-ticket"]').waitFor()
      assert.equal(await report.locator('body').evaluate(()=>window.bad),undefined)
      assert.equal(await report.locator('[data-kind="sketch-heatmap"]').count(),1)
      const all = await load(gallery)
      assert.equal(await all.locator('.mermaid svg').count(),2)
      for (const kind of kinds) assert.ok(await all.locator('[data-kind="'+kind+'"]').count(),kind)
      assert.equal(kinds.size + 2,41)
      await p.close()
    }
    assert.deepEqual(errors,[])
    assert.equal(fs.readdirSync(tmp).length,4)
    console.log('Crisp T3: 320/390/728/1453, full width, interactions, dark mode and sandbox passed.')
  } finally {
    await browser.close()
    fs.rmSync(tmp,{recursive:true,force:true})
  }
})().catch(e=>{console.error(e);process.exitCode=1})
