// Test the installed preferences panel against a private home and real rendered replies.
const {chromium}=require('playwright-core')
const assert=require('node:assert/strict')
const {execFileSync,spawn}=require('node:child_process')
const fs=require('node:fs'),path=require('node:path'),os=require('node:os')
const {pathToFileURL}=require('node:url')
const {once}=require('node:events')
const home=fs.mkdtempSync(path.join(os.tmpdir(),'crisp-prefs-'))
const env={...process.env,HOME:home,TMPDIR:home}
const skill=path.join(home,'skills','crisp-t3')
const prefs=path.join(home,'.config/crisp-desk/t3-reading.json')
const script=name=>path.join(skill,'scripts',name)
const run=(...args)=>execFileSync('python3',['-B',...args],{env,encoding:'utf8'}).trim()
const render=()=>pathToFileURL(run(script('render_t3.py'),path.join(skill,'examples/工程复盘.md'))).href

;(async()=>{
  run(path.resolve(__dirname,'../scripts/install_t3.py'),path.dirname(skill))
  const browser=await chromium.launch({executablePath:process.env.BROWSER,chromiumSandbox:true})
  const server=spawn('python3',['-B',script('t3_style.py'),'--serve'],{env,stdio:['ignore','pipe','inherit']})
  try {
    const url=(await once(server.stdout,'data'))[0].toString().trim()
    const panel=await browser.newPage({viewport:{width:370,height:780}})
    const errors=[]
    panel.on('pageerror',e=>errors.push(e.message))
    panel.setDefaultTimeout(2500)
    await panel.goto(url)
    const button=(name,p=panel)=>p.getByRole('button',{name,exact:true})
    const values=p=>p.locator('#t3-reading').evaluate(el=>[
      ...Array.from(el.querySelectorAll('input'),i=>i.valueAsNumber),
      el.querySelector('button[aria-pressed]')?.getAttribute('aria-pressed')])
    const defaults=[14,14,1.7,'true']
    assert.deepEqual(await values(panel),defaults)
    if (process.argv[2]) await panel.screenshot({path:path.join(process.argv[2],'crisp-panel.png')})
    for (const width of [320,390,560,900]) {
      await panel.setViewportSize({width,height:760})
      assert.ok(await panel.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    }
    const old=render()
    await button('大字').click()
    await panel.getByRole('slider',{name:'正文字号'}).fill('18')
    await button('报告排版').click()
    assert.deepEqual(await values(panel),[18,19,1.8,'false'])
    assert.ok(!fs.existsSync(prefs))
    const save=async()=>{
      await button('保存设置').click()
      await panel.getByText('已保存 · 新回复生效').waitFor()
    }
    await save()
    const stored=fs.readFileSync(prefs,'utf8')
    assert.deepEqual(JSON.parse(stored),{text:18,card:19,leading:1.8,report:false})
    const submit=(origin,data)=>panel.request.post(url,{data,headers:{Origin:origin}})
    assert.equal((await submit('https://invalid.example',JSON.parse(stored))).status(),403)
    assert.equal((await submit(new URL(url).origin,{...JSON.parse(stored),text:250})).status(),400)
    await panel.reload()
    assert.deepEqual(await values(panel),[18,19,1.8,'false'])
    const page=await browser.newPage()
    page.setDefaultTimeout(3500)
    await page.route('https://sample.invalid/',r=>r.fulfill({contentType:'text/html',
      body:'<iframe sandbox="allow-scripts"></iframe>'}))
    await page.goto('https://sample.invalid/')
    const fresh=render()
    await page.locator('iframe').evaluate((el,src)=>{el.srcdoc=src},fs.readFileSync(new URL(fresh),'utf8'))
    const reply=page.frameLocator('iframe')
    assert.deepEqual(await values(reply),[18,19,1.8,'false'])
    assert.deepEqual(await reply.locator('#read').evaluate(n=>[getComputedStyle(n).fontSize,
      getComputedStyle(n.querySelector('.widget')).fontSize,getComputedStyle(n).lineHeight]),['18px','19px','32.4px'])
    await page.goto(old)
    assert.deepEqual(await values(page),defaults)
    await page.goto(fresh)
    assert.deepEqual(await values(page),[18,19,1.8,'false'])
    assert.ok(await page.locator('.cs-jump').isHidden())
    await button('样式',page).click()
    await button('大字',page).click()
    await button('报告排版',page).click()
    assert.ok(await page.locator('.cs-jump').isVisible())
    await button('恢复默认',page).click()
    assert.deepEqual(await values(page),[18,19,1.8,'false'])
    assert.equal(fs.readFileSync(prefs,'utf8'),stored)
    await button('恢复默认').click()
    await save()
    await page.goto(render())
    assert.deepEqual(await values(page),defaults)
    fs.writeFileSync(prefs,'{bad')
    await page.goto(render())
    assert.deepEqual(await values(page),defaults)
    // A T3 action opens a fixed URL itself, independently of the system browser.
    const preview=spawn('python3',['-B','-c','import t3_style; t3_style.serve(preview_port=0)'],
      {env,cwd:path.dirname(script('t3_style.py')),stdio:['ignore','pipe','inherit']})
    try {
      const start=(await once(preview.stdout,'data'))[0].toString().trim().split('\n')[0]
      assert.equal(new URL(start).pathname,'/crisp-style')
      await panel.goto(start)
      assert.notEqual(panel.url(),start)
      assert.deepEqual(await values(panel),defaults)
      assert.equal((await panel.request.get(start,{headers:{'Sec-Fetch-Site':'cross-site'}})).status(),404)
      assert.equal((await panel.request.post(start,{headers:{Origin:new URL(start).origin},data:JSON.parse(stored)})).status(),403)
      await button('大字').click()
      await save()
      await panel.goto(start)
      assert.deepEqual(await values(panel),[20,19,1.8,'true'])
    } finally {
      preview.kill()
    }
    assert.deepEqual(errors,[])
    console.log('Global preferences panel: preview, save, reload, inheritance, local override and reset passed.')
  } finally {
    server.kill()
    await browser.close()
    fs.rmSync(home,{recursive:true,force:true})
  }
})().catch(e=>{console.error(e);process.exitCode=1})
