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
    input, encoding:'utf8', cwd:tmp, env:{...process.env, HOME:tmp, TMPDIR:tmp, HERMES_HOME:tmp}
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
    const bar=['~~~sketch-bar','title: 类别','甲: 10','乙: 30','~~~']
    const line=['~~~sketch-line','title: 趋势','一月: 7','二月: 9','~~~']
    const comparison=['## 两种价格',...bar,'## 趋势变化',...line,
      '## 独立一节',...bar,'中间的解释要保持原位。','## 后续走势',...line,
      '另一组','## 构成','~~~sketch-waffle','subtitle: 调查样本','unit: %','甲: 70 blue','乙: 30 mint','~~~',
      '## 指定宽度','~~~sketch-bar','@style: w=260','甲: 10','乙: 30','~~~'].join('\n')
    const charts=render(comparison)
    const review=render(['# 评审','> **来源**　==模拟数据==　　**环境**　预发','## 一、结论','~~~sketch-grid','cols: 4',
      '- 389 ms | 延迟 | coral | 超标','- 1.20% | 错误率 | amber | 超标',
      '- 1800 QPS | 峰值 | mint | 通过','- 1950 QPS | 首次超标 | blue | 延迟超标','~~~',
      '## 二、依据','~~~sketch-grouped-bar','series: 甲, 乙','A: 10, 20','B: 18, 32','~~~',
      '## 三、计划','~~~sketch-text','- [ ] 复测','~~~'].join('\n'))
    const plain = render('普通回复也能调整字号。')
    const prose = render(['# Title','***','## 一段带有 **重点** 的长标题，在窄屏换行后仍要对齐正文',
      '### Three','#### Four','##### Five','###### Six','==重点== [链接](https://example.org) `==代码==`',
      'a == b && c == d，a===b===c',
      '> 第一行','> 第二行','- [x] 完成','---','| A | B |','| - | - |','| 1 | 2 |','| 3 | 4 |',
      '~~~txt','==原文==','~~~','~~~sketch-table','甲 | 乙','1 | 2','~~~',
      '~~~sketch-text','@style: w=260','指定宽度','---','下一段','~~~',
      '~~~sketch-grid','cols: 2','- 1800 QPS | 最高通过档 | mint | 模拟数据',
      '- 389 ms / 1.20% | 验收结果 | coral | 两项超标','~~~'].join('\n'))
    const kinds = new Set([...guide.matchAll(/^```(sketch-[\w-]+)$/gm)].map(m=>m[1]))
    const errors = []
    for (const width of [320,390,728,1453]) {
      const p = await browser.newPage({viewport:{width,height:1050},offline:true,hasTouch:width<600})
      p.setDefaultTimeout(3500)
      p.on('pageerror', e=>errors.push(e.message))
      p.on('request', r=>{if (r.url()!=='https://sample.invalid/') errors.push(r.url())})
      await p.route('https://sample.invalid/',r=>r.fulfill({contentType:'text/html',
        body:'<style>body{margin:0}iframe{width:100%;height:725px;border:0}</style><iframe sandbox="allow-scripts"></iframe>'}))
      await p.goto('https://sample.invalid/')
      const load = async (html,codeBlocks=0)=>{
        const themed = html.replace('<head>','<head><style id="t3-theme">html{padding:8px}</style>')
        await p.locator('iframe').evaluate((e,src)=>e.srcdoc=src,themed)
        const f = p.frameLocator('iframe')
        await f.locator('#read > :first-child').waitFor()
        assert.equal(await f.locator('pre').count(),codeBlocks)
        assert.equal(await f.locator('.cs-chart-error').count(),0)
        assert.equal(await f.locator('html').evaluate(el=>el.scrollWidth),width)
        assert.deepEqual(await f.locator('#read').evaluate(el=>[el.offsetLeft,el.offsetWidth]),[0,width])
        return f
      }
      const press = async locator=>width<600?locator.tap():locator.click()
      const long=await load(review)
      const jump=long.getByRole('navigation',{name:'报告章节'})
      assert.equal(await long.locator('.cs-meta > span').count(),2)
      const type=await long.locator('#read').evaluate(root=>{
        const size=s=>parseFloat(getComputedStyle(root.querySelector(s)).fontSize)
        return [size('h1'),size('h2'),size('.cs-metrics .sketch-card-title > span'),size('.cs-unit')]
      })
      assert.ok(type[0]>type[1] && type[1]>16 && type[2]>type[3] && type[3]>13)
      if (width===1453) assert.deepEqual(type.slice(0,3).map(Math.round),[22,18,25])
      assert.equal(await long.locator('.cs-metrics .sketch-card-title > span').first().textContent(),'389 ms')
      assert.equal(await jump.locator('button').count(),3)
      const columns=()=>long.locator('.cs-metrics').evaluate(g=>getComputedStyle(g).gridTemplateColumns.split(' ').length)
      assert.equal(await columns(),width===1453?4:2)
      assert.equal(await long.locator('.cs-data-chart').evaluate(g=>g.offsetWidth),width)
      await press(jump.getByText('计划',{exact:true}))
      assert.equal(await long.locator('h2:focus').textContent(),'三、计划')
      await press(long.getByRole('checkbox'))
      await press(long.getByRole('button',{name:'样式',exact:true}))
      await press(long.getByRole('button',{name:'大字',exact:true}))
      assert.equal(await columns(),width===1453?4:width<=390?1:2)
      await press(long.getByRole('button',{name:'报告排版'}))
      assert.ok(await jump.isHidden())
      await press(long.getByRole('button',{name:'恢复默认'}))
      assert.ok(await jump.isVisible())
      assert.equal(await columns(),width===1453?4:2)
      assert.ok(await long.getByRole('checkbox').isChecked())
      const simple=await load(plain)
      assert.equal(await simple.locator('.cs-jump').count(),0)
      const styleButton=simple.getByRole('button',{name:'样式',exact:true})
      await press(styleButton)
      assert.equal(await simple.getByRole('slider').count(),2)
      assert.equal(await simple.getByRole('button',{name:'编辑'}).count(),0)
      await press(simple.getByRole('button',{name:'大字',exact:true}))
      assert.equal(await simple.locator('#read p').evaluate(e=>getComputedStyle(e).fontSize),'20px')
      const text = await load(prose,1)
      const sizes=()=>text.locator('#read').evaluate(root=>{
        const style=s=>getComputedStyle(root.querySelector(s))
        return [style('p').fontSize,style('.cs-table-card td').fontSize,style('p').lineHeight]
      })
      assert.deepEqual(await sizes(),['14px','14px','23.8px'])
      await press(styleButton)
      await text.getByRole('slider',{name:'正文字号'}).fill('22')
      await text.getByRole('slider',{name:'卡片字号'}).fill('19')
      await text.getByRole('slider',{name:'行距'}).fill('2')
      assert.deepEqual(await sizes(),['22px','19px','44px'])
      assert.equal(await text.locator('#read > hr').first().evaluate(e=>e.offsetWidth),width)
      assert.equal(await text.locator('html').evaluate(e=>e.scrollWidth),width)
      await press(text.getByRole('button',{name:'恢复默认'}))
      assert.deepEqual(await sizes(),['14px','14px','23.8px'])
      await text.getByRole('slider',{name:'行距'}).press('Escape')
      assert.equal(await styleButton.getAttribute('aria-expanded'),'false')
      for (const colorScheme of ['dark','light']) {
        await p.emulateMedia({colorScheme})
        await text.locator('body.theme-'+colorScheme).waitFor()
        const styles=await text.locator('#read').evaluate(root=>{
          const style=(selector,pseudo)=>getComputedStyle(root.querySelector(selector),pseudo)
          const heading=style('h2','::before')
          const missing=['h1','h3','h4','h5','h6','pre','a'].filter(s=>
            style(s,s==='h1'||s==='a'?'::after':'::before').content==='none')
          return {badge:heading.content,background:heading.backgroundColor,ink:style('h2').color,missing,
            zebra:style('tbody tr:first-child td').backgroundColor!==style('tbody tr:last-child td').backgroundColor}
        })
        const dark=colorScheme==='dark'
        const dividers=await text.locator('#read hr').evaluateAll(nodes=>nodes.map(el=>{
          const box=el.getBoundingClientRect(), parent=el.parentElement.getBoundingClientRect()
          return [box.left-parent.left,box.right-parent.right,box.height,getComputedStyle(el).borderTopColor]
        }))
        assert.deepEqual(dividers,Array(3).fill([0,0,1,dark?'rgb(58, 70, 89)':'rgb(203, 213, 225)']))
        const gap=await text.locator('#read > hr + h2').evaluate(h=>
          h.getBoundingClientRect().top-h.previousElementSibling.getBoundingClientRect().bottom)
        assert.ok(gap>=12 && gap<=20)
        const cards=await text.locator('.sketch-card').evaluateAll(nodes=>nodes.map(n=>n.offsetLeft))
        assert.equal(cards[0]===cards[1],width===320)
        assert.deepEqual(styles,{badge:'"H2"',background:dark?'rgb(127, 166, 212)':'rgb(82, 126, 174)',
          ink:dark?'rgb(226, 232, 240)':'rgb(38, 52, 71)',missing:[],zebra:true})
      }
      assert.equal(await text.locator('blockquote').count(),1)
      assert.match(await text.locator('#read').innerText(),/a == b && c == d，a===b===c/)
      assert.equal(await text.locator('mark').innerText(),'重点')
      assert.equal(await text.locator('p code').innerText(),'==代码==')
      assert.equal(await text.locator('pre code').innerText(),'==原文==')
      assert.equal(await text.locator('li input:checked').count(),1)
      assert.equal(await text.locator('[data-kind="sketch-table"]').evaluate(e=>e.offsetWidth),width)
      assert.equal(await text.locator('[data-kind="sketch-text"]').evaluate(e=>e.offsetWidth),260)
      const f = await load(trip)
      await press(f.getByRole('button',{name:'周日'}))
      assert.match(await f.locator('.day-panel.is-current').innerText(),/竹林/)
      await press(f.getByRole('checkbox',{name:'交通卡'}))
      assert.match(await f.locator('.trip-stat').innerText(),/2 \/ 5/)
      await press(f.getByRole('button',{name:'两天餐费 已付'}))
      assert.match(await f.locator('.trip-foot').innerText(),/已付 22,000/)
      await press(f.locator('summary'))
      assert.equal(await f.locator('details[open]').count(),1)
      // Inline amount edits must preserve the two other edits inside this row.
      const amount=f.getByRole('button',{name:/^两天餐费金额/})
      await press(amount)
      const cost=f.locator('.t3-cost')
      await cost.fill('8100')
      await cost.press('Enter')
      await press(styleButton)
      await press(f.getByRole('button',{name:'大字',exact:true}))
      assert.match(await f.locator('.trip-foot').innerText(),/已付 22,100/)
      assert.match(await f.locator('.trip-stat').innerText(),/2 \/ 5/)
      await press(f.getByRole('button',{name:'恢复默认'}))
      await press(styleButton)
      const button=name=>f.getByRole('button',{name,exact:true})
      await press(button('编辑'))
      const timeline=f.locator('.day-panel.is-current [data-block]')
      await press(timeline.locator('.t3-pencil'))
      const editor=f.locator('.t3-editor')
      await editor.getByLabel('时间').first().fill('07:30')
      assert.match(await editor.locator('.t3-preview').innerText(),/07:30/)
      await press(button('外观'))
      await editor.getByLabel('宽度 px').fill('285')
      await editor.getByLabel('边框').selectOption('dashed')
      await press(button('应用'))
      assert.equal(await timeline.evaluate(n=>n.offsetWidth),285)
      assert.match(await timeline.innerText(),/07:30/)
      await press(timeline.locator('.t3-pencil'))
      await press(button('源码'))
      await editor.locator('textarea').fill('```\ninvalid')
      assert.ok(await button('应用').isDisabled())
      await press(button('取消'))
      assert.match(await timeline.innerText(),/07:30/)
      await press(button('完成'))
      await f.locator('body').evaluate(()=>{ document.execCommand=()=>false })
      await press(button('复制 Markdown'))
      const copied=await f.locator('#t3-copy textarea').inputValue()
      assert.match(copied,/@style: w=285, borderstyle=dashed\nflag blue \| 07:30/)
      assert.match(copied,/\[x\] 餐饮 \| mint \| 两天餐费 \| 8100/)
      assert.match(copied,/\[x\] 交通卡/)
      assert.match(copied,/flag mint \| 08:30/)
      assert.match(await f.locator('#t3-copy').innerText(),/已选中/)
      await press(button('关闭'))
      await press(button('撤销'))
      assert.match(await timeline.innerText(),/08:00/)
      assert.equal(await f.locator('html').evaluate(n=>n.scrollWidth),width)
      if (width===728) {
        const grip=timeline.locator('[data-resize=wh]')
        await timeline.hover()
        const rect=await grip.boundingBox(), start=await timeline.boundingBox()
        await p.mouse.move(rect.x+10,rect.y+10)
        await p.mouse.down()
        await p.mouse.move(rect.x-90,rect.y+54,{steps:5})
        await p.mouse.up()
        const end=await timeline.boundingBox()
        assert.ok(Math.abs(end.width-start.width+100)<2 && Math.abs(end.height-start.height-44)<2)
        await button('复制 Markdown').click()
        assert.match(await f.locator('#t3-copy textarea').inputValue(),/@style: w=\d+, h=\d+\nflag blue/)
        await button('关闭').click()
        await button('撤销').click()
        assert.equal((await timeline.boundingBox()).width,start.width)
      }
      await p.emulateMedia({colorScheme:'dark'})
      await f.locator('body.theme-dark').waitFor()
      const pair=await load(charts)
      const positions=()=>pair.locator('#read .widget').evaluateAll(items=>items.map(e=>{
        const {x,y,width}=e.getBoundingClientRect()
        return {x,y,width}
      }))
      const initial=await positions()
      const [first,second,third,fourth,share,fixed]=initial
      assert.equal(await pair.locator('.sketch-waffle .sketch-inkplot-sub').innerText(),'调查样本')
      assert.ok(share.y<fixed.y && fixed.width===260)
      if (width===1453) {
        assert.equal(first.y,second.y)
        assert.ok(second.x>first.x+first.width && second.x+second.width===width)
        await press(button('编辑'))
        await press(pair.locator('.t3-pencil').first())
        await pair.locator('.t3-editor').getByLabel('数值').first().fill('15')
        await press(button('应用'))
        await press(button('复制 Markdown'))
        assert.equal(await pair.locator('#t3-copy textarea').inputValue(),comparison.replace('甲: 10','甲: 15'))
        await press(button('关闭'))
        await press(button('撤销'))
        assert.deepEqual(await positions(),initial)
      } else {
        assert.ok(first.y<second.y && first.x===second.x)
      }
      assert.ok(third.y<fourth.y && third.x===fourth.x)
      assert.equal(await pair.locator('h2').first().evaluate(h=>getComputedStyle(h,'::before').content),'"H2"')
      const report = await load(reading)
      await report.locator('[data-kind="sketch-ticket"]').waitFor()
      assert.equal(await report.locator('body').evaluate(()=>window.bad),undefined)
      assert.equal(await report.locator('[data-kind="sketch-heatmap"]').count(),1)
      const all = await load(gallery)
      assert.equal(await all.locator('.mermaid svg').count(),2)
      assert.ok(await all.locator('.cs-jump details:not([open])').isVisible())
      for (const kind of kinds) assert.ok(await all.locator('[data-kind="'+kind+'"]').count(),kind)
      assert.equal(kinds.size + 2,57)
      assert.equal(await all.locator('#read .cs-data-chart').count(),16)
      await p.close()
    }
    // File mode saves a separate UTF-8 Markdown file, including nested checkboxes.
    const standalone=await browser.newPage({offline:true})
    standalone.on('pageerror',e=>errors.push(e.message))
    const md=['# 独立测试','','```sketch-row','@style: w=540','=== sketch-text','','@style: radius=lg','- [ ] 排队',
      '=== sketch-text','- [ ] 排队','```','','~~~sketch-bar','title: 页数','三月: 5 blue','四月: 7 mint','~~~',
      '','```mermaid','flowchart LR',' A[出发] --> B[到达]','```',''].join('\r\n')
    const file=path.join(tmp,'test.html')
    fs.writeFileSync(file,render(md))
    await standalone.goto(require('node:url').pathToFileURL(file).href)
    await standalone.getByRole('button',{name:'样式',exact:true}).click()
    await standalone.getByRole('button',{name:'大字',exact:true}).click()
    await standalone.reload()
    assert.equal(await standalone.locator('#read').evaluate(n=>getComputedStyle(n).fontSize),'20px')
    await standalone.getByRole('checkbox',{name:'排队'}).first().click()
    assert.equal(await standalone.locator('.desk-task input:checked').count(),1)
    await standalone.getByText('编辑',{exact:true}).click()
    await standalone.locator('[data-kind="sketch-bar"] .t3-pencil').click()
    await standalone.getByLabel('数值').first().fill('9')
    await standalone.getByText('应用',{exact:true}).click()
    await standalone.locator('[data-kind="mermaid"] .t3-pencil').click()
    await standalone.getByText('外观',{exact:true}).click()
    await standalone.getByLabel('宽度 px').fill('450')
    await standalone.getByText('应用',{exact:true}).click()
    const downloading=standalone.waitForEvent('download')
    await standalone.getByText('保存 Markdown').click()
    const download=await downloading
    assert.match(download.suggestedFilename(),/编辑版\.md$/)
    const edited=fs.readFileSync(await download.path(),'utf8')
    assert.equal(edited,md.replace('[ ]','[x]').replace('三月: 5','三月: 9').replace('flowchart LR','%% @style: w=450\r\nflowchart LR'))
    fs.writeFileSync(file,render(edited))
    await standalone.reload()
    assert.equal(await standalone.locator('.desk-task input:checked').count(),1)
    assert.equal(await standalone.locator('.mermaid svg').count(),1)
    assert.equal(await standalone.locator('[data-kind="mermaid"]').evaluate(n=>n.offsetWidth),450)
    assert.equal(await standalone.locator('pre,.cs-chart-error').count(),0)
    await standalone.close()
    assert.deepEqual(errors,[])
    assert.equal(fs.readdirSync(tmp).length,11)
    console.log('Crisp T3: 320/390/728/1453, responsive cards, edits, sandbox copy, dark mode and Markdown round trip passed.')
  } finally {
    await browser.close()
    fs.rmSync(tmp,{recursive:true,force:true})
  }
})().catch(e=>{console.error(e);process.exitCode=1})
