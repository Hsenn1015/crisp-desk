// Run with NODE_PATH pointing to playwright-core, BROWSER pointing to Chromium.
const {chromium} = require('playwright-core')
const {readFileSync, mkdtempSync} = require('node:fs')
const {join} = require('node:path')
const {tmpdir} = require('node:os')
const assert = require('node:assert/strict')
const root = join(__dirname,'..')
const read = p=>readFileSync(join(root,p),'utf8')
const assets = ['travel','charts','blocks','cards','plots','canvas','diagrams','data-charts','engineering']
const reader = (file)=>file==='/reader.js' ? ['widgets',...assets,'reader'].map(f=>read('assets/'+f+'.js')).join('\n') :
  ['theme',...assets].map(f=>read('assets/'+f+'.css')).join('\n')
const stamp=()=>new Date().toISOString()
const m=(id,role,body,status='done')=>({id,role,body,status,created:stamp()})
const chart='这周写了 18 篇，比上周多 5 篇。\n\n```sketch-bar\n一: 2 #b8bec2\n二: 3 #b8bec2\n三: 5 mint\n四: 1 #b8bec2\n五: 3 #b8bec2\n六: 2 #b8bec2\n日: 2 #b8bec2\n```'
const chats=[{id:'a',title:'这周的笔记',preview:'整理好了，原文链接也放进去了。',updated:stamp(),status:'done'},
  {id:'b',title:'调研进度',preview:'完成调研小结',updated:stamp(),status:'done'}]
const messages={a:[m(1,'user','这周我写了多少篇笔记？'),m(2,'assistant',chart),m(3,'user','主要写了些什么？'),
  m(4,'assistant','读书摘记最多，有 8 篇。还有 6 篇工作记录和 4 篇随手记。'),m(5,'user','把读书摘记整理到一起吧。'),
  m(6,'assistant',chats[0].preview)],b:[m(7,'assistant',read('tests/report.md'))]}
;(async()=>{
  const out=mkdtempSync(join(tmpdir(),'crisp-chat-ui-'))
  console.log(out)
  const b=await chromium.launch({executablePath:process.env.BROWSER})
  try {
    const p=await b.newPage({viewport:{width:1080,height:766},serviceWorkers:'block'})
    const errors=[],posts=[]
    let fail=false,expired
    p.on('pageerror',err=>errors.push(err.message))
    p.on('console',msg=>{if(msg.type()==='error'&&msg.text().includes('Content Security Policy'))errors.push(msg.text())})
    await p.route('**/*',route=>{
      const req=route.request(),u=new URL(req.url()),path=u.pathname
      if(u.host!=='localhost:49151'){errors.push(u.origin);return route.abort()}
      if(path.startsWith('/api/'))assert.equal(req.headers()['x-crisp'],'1')
      const access=u.protocol==='https:'
      if(path==='/api/device')return route.fulfill({json:access?{mac:false,logged:true,access:true}:{mac:true,logged:true}})
      if(path==='/cdn-cgi/access/logout')return route.fulfill({contentType:'text/html',body:'Signed out'})
      if(path==='/api/logout'){errors.push(path);return route.abort()}
      if(path==='/api/chats'&&expired)return route.fulfill(expired)
      if(path==='/api/chats')return route.fulfill({json:{chats}})
      if(path==='/api/receipt')return route.fulfill({json:{chat_id:null}})
      if(path.startsWith('/api/chats/')){
        const item=chats.find(x=>path.endsWith('/'+x.id))
        return route.fulfill({json:{...item,messages:messages[item.id]}})
      }
      if(path==='/api/messages'){
        const data=req.postDataJSON(),id=data.chat_id||'new'
        posts.push(data)
        if(fail)return route.abort()
        if(!data.chat_id){
          messages[id]=[]
          chats.unshift({id,title:data.body,preview:data.body})
        }
        const item=chats.find(x=>x.id===id)
        item.status='pending'
        item.updated=stamp()
        messages[id].push(m('u'+posts.length,'user',data.body),m('a'+posts.length,'assistant','','pending'))
        setTimeout(()=>{
          item.status='done'
          item.updated=stamp()
          const last=messages[id].at(-1)
          last.status='done'
          last.body='收到。\n\n<script>window.bad=1</script>'
        },800)
        return route.fulfill({json:{chat_id:id}})
      }
      if(path==='/manifest.webmanifest'||path==='/icon.png')return route.fulfill({status:204})
      const file=path==='/'?'/index.html':path
      return route.fulfill({contentType:file.endsWith('html')?'text/html;charset=utf-8':file.endsWith('css')?'text/css':'application/javascript',
        headers:{'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; script-src 'self'; object-src 'none'"},
        body:file.startsWith('/reader.')?reader(file):read('chat/static'+file)})
    })
    p.setDefaultTimeout(5000)
    const shot=async(name)=>{await p.waitForTimeout(150);await p.screenshot({path:join(out,name+'.png')})}
    const overflow=async()=>assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('#desk,main,#scroll,#read,#composer,.message,.bubble')].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.className||el.id)),[])
    const viewport=width=>p.setViewportSize({width,height:844})
    await p.goto('http://localhost:49151/')
    await p.waitForSelector('.chart .kb-col')
    await shot('desktop')
    await viewport(390)
    await shot('phone')
    await p.click('#previous')
    await shot('list')
    await p.getByText('调研进度',{exact:true}).click()
    await p.waitForSelector('.sketch-step')
    await shot('report')
    for(const width of [320,390,740,741,1080]){await viewport(width);await overflow()}
    await p.click('#more')
    await p.waitForSelector('#options a[href="/pair"]')
    assert.equal(await p.textContent('#logout'),'退出登录')
    await p.click('#show-source')
    assert.equal(await p.textContent('#source pre'),messages.b[0].body)
    const [file]=await Promise.all([p.waitForEvent('download'),p.click('#download')])
    assert.equal(readFileSync(await file.path(),'utf8'),messages.b[0].body)
    await p.keyboard.press('Escape')
    chats.push({id:'all',title:'全部组件',updated:stamp(),status:'done',preview:'预览'})
    messages.all=[m('full','assistant',read('references/components.md'))]
    await p.goto('http://localhost:49151/?chat=all')
    await p.waitForSelector('.sketch-flip')
    assert.equal(await p.locator('.mermaid svg').count(),2)
    assert.equal(await p.locator('#read pre').count(),0)
    for(const width of [320,390,740,741,1080]) { await viewport(width); await overflow() }
    await p.click('.sketch-flip')
    await p.waitForSelector('.sketch-flip.is-flipped')
    const before=await p.evaluate(()=>document.querySelector('#scroll').scrollTop)
    messages.all.push(m('other','assistant','来自另一台设备'))
    chats.at(-1).updated=stamp()
    await p.evaluate(()=>window.dispatchEvent(new Event('online')))
    await p.getByText('来自另一台设备').waitFor()
    assert.equal(await p.locator('.sketch-flip.is-flipped').count(),1)
    assert.equal(await p.evaluate(()=>document.querySelector('#scroll').scrollTop),before)
    await p.click('#new-chat')
    await shot('first')
    await p.click('.examples button:first-child')
    await p.fill('#input','新的对话')
    await p.locator('#input').dispatchEvent('keydown',{key:'Enter',isComposing:true})
    await p.press('#input','Shift+Enter')
    assert.equal(posts.length,0)
    await p.press('#input','Enter')
    await p.waitForSelector('.waiting')
    assert.equal(posts.length,1)
    assert.equal(posts[0].chat_id,null)
    assert.equal(await p.isDisabled('#send'),true)
    await p.waitForSelector('.assistant:not(.waiting)')
    assert.equal(await p.evaluate(()=>window.bad),undefined)
    await p.fill('#input','继续')
    fail=true
    await p.click('#send')
    await p.waitForSelector('#problem')
    fail=false
    await p.click('#retry')
    await p.waitForSelector('.waiting')
    assert.equal(posts[2].request_id,posts[1].request_id)
    assert.equal(posts[2].chat_id,'new')
    await p.waitForSelector('.waiting',{state:'detached'})
    const origin='https://localhost:49151'
    await p.goto(origin+'/')
    await p.waitForSelector('#status.ready')
    for(const response of [{status:302,headers:{Location:'/login'}},{contentType:'text/html',body:'Sign in'},{status:401}]){
      expired=response
      await p.evaluate(()=>window.dispatchEvent(new Event('online')))
      await p.getByText(/刷新页面重新登录/).waitFor()
      expired=null
      await Promise.all([p.waitForEvent('load'),p.click('#retry')])
      await p.waitForSelector('#status.ready')
    }
    await p.click('#more')
    assert.equal(await p.isVisible('#options a[href="/pair"]'),false)
    assert.equal(await p.textContent('#logout'),'退出 Cloudflare Access')
    p.once('dialog',d=>d.dismiss())
    await p.click('#logout')
    assert.equal(await p.isVisible('#logout'),true)
    p.once('dialog',d=>d.accept())
    await Promise.all([p.waitForURL(origin+'/cdn-cgi/access/logout'),p.click('#logout')])
    assert.deepEqual(errors,[])
    console.log('chat responsive layout, render, export, IME, pending, retry, follow-up and Access logout passed')
  } finally {await b.close()}
})().catch(e=>{console.error(e);process.exit(1)})
