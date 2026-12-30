const {chromium}=require('playwright-core')
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path')
const read=name=>fs.readFileSync(path.join(__dirname,'..','assets',name),'utf8')
const source=read('diagrams.js'), style=read('theme.css')+'\n'+read('diagrams.css')
const hash=s=>require('node:crypto').createHash('sha256').update(s).digest('base64')
const samples=require('./preview-mermaid.json').map(x=>x.source)
;(async()=>{
  const browser=await chromium.launch({executablePath:process.env.BROWSER})
  try {
    const p=await browser.newPage({viewport:{width:940,height:780},offline:true,hasTouch:true})
    const errors=[]
    p.on('request',r=>errors.push(r.url()))
    p.on('pageerror',e=>errors.push(e.message))
    p.on('console',e=>{if(e.type()==='error')errors.push(e.text())})
    await p.setContent(`<!doctype html><meta charset="utf-8">
      <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${hash(source)}'; style-src 'sha256-${hash(style)}'">
      <style>${style}</style><body class="theme-light"><article id="read"></article>
      <iframe hidden></iframe><script>${source}</script>`)
    const render=items=>p.evaluate(items=>items.map(s=>{
      const box=document.createElement('div')
      box.className='widget'
      const ok=renderDiagram(s,box)
      if (ok) document.querySelector('#read').append(box)
      else if (box.childNodes.length) throw Error('Partial diagram')
      return ok
    }),items)
    assert.deepEqual(await render(samples),[true,true])
    const count=async (s,n)=>assert.equal(await p.locator(s).count(),n,s)
    await count('.mermaid svg',2)
    await count('.dg-node',7)
    await count('.dg-edge',8)
    await count('.dg-number',4)
    await count('.dg-note',1)
    await count('.dg-bar',1)
    await count('.dg-dash',2)
    await count('.dg-label',3)
    assert.match(await p.locator('.mermaid').first().textContent(),/一键转换/)
    const shot=async name=>{if(process.argv[2])await p.screenshot({path:path.join(process.argv[2],name+'.png')})}
    await shot('diagrams')
    await p.evaluate(()=>document.body.className='theme-dark')
    await shot('diagrams-dark')
    for(const width of [320,390,740,940]){
      await p.setViewportSize({width,height:700})
      const overflow=()=>p.evaluate(()=>[...document.querySelectorAll('body,#read,.widget,.mermaid')].some(n=>n.scrollWidth>n.clientWidth+1))
      assert.equal(await overflow(),false)
      const zoom=p.locator('.mermaid button').first()
      const fits=()=>p.evaluate(()=>{const n=document.querySelector('.dg-scroll');return n.scrollWidth<=n.clientWidth+1})
      assert.ok(await fits())
      await zoom.tap()
      assert.equal(await overflow(),false)
      assert.ok(!await fits())
      if(width===390) await shot('diagrams-zoom')
      await zoom.tap()
      assert.ok(await fits())
    }
    const extra=['graph TD; A(开始) --> B{保存？}; B -->|是| C((完成)); B -.->|否| A',
      'flowchart RL\nA[变化] ==> B[[处理]] --- C([终点])',
      'graph BT\nA<-->B\nB-->B',
      'sequenceDiagram\nA->>+B: 请求\nB->>B: 自检\nB-->>-A: 回执',
      'sequenceDiagram\nautonumber\nactor A as 用户\nparticipant B as 服务\nA->>+B: 发送\nalt 授权通过\nB-->>-A: 回执\nelse 超时\nB-->>-A: 请重试\nend',
      'flowchart LR\nA["<img src=x onerror=alert(1)>"] --> B["<script>bad()</script>"]']
    assert.deepEqual(await render(extra),extra.map(()=>true))
    await count('rect.dg-frame',1)
    await count('path.dg-frame',1)
    await count('.dg-kind',2)
    await count('.mermaid :is(script,a,image,foreignObject,img,style,[href],[onload],[onerror])',0)
    assert.match(await p.locator('.mermaid').last().textContent(),/<script>bad/)
    assert.match(await p.locator('.mermaid').nth(3).textContent(),/变化/)
    for(const header of ['flowchart','graph;','flowchart LR','graph TD','flowchart TB','graph RL','graph BT']){
      assert.deepEqual(await render([header+'\nA[起点] --> B[终点]']),[true])
      const [a,b]=await p.locator('.mermaid').last().locator('.dg-node').evaluateAll(nodes=>
        nodes.map(n=>n.getBoundingClientRect().toJSON()))
      const direction=header.split(' ')[1]||'LR'
      if(direction==='LR'||direction==='RL')assert.ok(direction==='LR'?b.left>a.right:a.left>b.right,header)
      else assert.ok(direction==='BT'?a.top>b.bottom:b.top>a.bottom,header)
    }
    const bad=['flowchart XY\nA --> B','flowchart TB\nA -->','flowchart LR\nA[缺少括号','graph TD\nA-->B\nclick A "https://example.org"',
      '%%{init: {}}%%\ngraph TD\nA','sequenceDiagram\nA->>B: 信息\nactivate B',
      'sequenceDiagram\nnot a message','sequenceDiagram\nalt 中断\nA->>B: 没有 end',
      'graph TD\nsubgraph title','classDiagram\nA','flowchart LR\n'+'A'.repeat(25000)]
    assert.deepEqual(await render(bad),bad.map(()=>false))
    assert.equal(await p.evaluate(s=>{
      const d=document.querySelector('iframe').contentDocument
      return renderDiagram(s,d.body) && d.body.querySelector('svg').ownerDocument===d
    },samples[0]),true)
    await p.locator('rect.dg-frame').scrollIntoViewIfNeeded()
    await shot('diagrams-extra')
    assert.deepEqual(errors,[])
    console.log('Offline flowcharts and sequence diagrams passed. Checked CSP, iframe, source changes, fallbacks and zoom.')
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)})
