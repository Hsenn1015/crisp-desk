// Same environment as chat-live.cjs. No real channels, credentials or model calls.
const {chromium}=require('playwright-core')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const {join}=require('node:path')
const {readFileSync,mkdirSync}=require('node:fs')
const assert=require('node:assert/strict')
const sample=join(__dirname,'../examples/阅读进度.json')
const fixture=`
import socket,sys,tempfile
from pathlib import Path
from aiohttp import web
sys.path.insert(0,'chat')
from server import Channel
async def ask(*args):
    raise AssertionError('Unexpected message')
with tempfile.TemporaryDirectory() as folder, socket.socket() as sock:
    sock.bind(('127.0.0.1',0))
    host,port=sock.getsockname()
    channel=Channel(Path(folder),host,port,host,ask=ask)
    fence=chr(96)*3
    msg=f"""## 本周读书手记
{fence}sketch-x-notes2
书名: 树的秘密生活
章节: 森林里的友谊
{fence}

{fence}sketch-x-reading-progress
书名: 树的秘密生活
总页数: 300
已读页数: 96
{fence}"""
    with channel.db as db:
        db.execute("INSERT INTO chats(id,title) VALUES(?,?)",('a'*24,'本周读书手记'))
        db.execute("INSERT INTO chat_state(chat) VALUES(?)",('a'*24,))
        db.execute("INSERT INTO messages(chat,role,body,created,status) VALUES(?,'assistant',?,?,'done')",
                   ('a'*24,msg,'2026-01-01T08:00:00Z'))
    web.run_app(channel.application(),sock=sock,print=lambda _:print(channel.url))
`
async function main(){
  const server=spawn(process.env.PYTHON||'python3',['-u','-B','-c',fixture],{cwd:join(__dirname,'..'),stdio:['ignore','pipe','inherit']})
  let browser
  try {
    const [data]=await Promise.race([once(server.stdout,'data'),once(server,'exit')])
    const url=String(data).trim()
    assert.match(url,/^http:\/\/127\.0\.0\.1:\d+$/)
    browser=await chromium.launch({executablePath:process.env.BROWSER})
    const errors=[]
    let pairCode
    for(const width of [1280,390]){
      const mobile=width===390
      const p=await browser.newPage({viewport:{width,height:860},isMobile:mobile,hasTouch:mobile})
      p.setDefaultTimeout(7000)
      p.on('pageerror',e=>errors.push(e.message))
      const requests=[]
      await p.route('**/*',async route=>{
        const req=route.request(),u=new URL(req.url())
        if(u.origin!==url||u.pathname==='/api/messages'){errors.push(u.pathname);return route.abort()}
        requests.push(u.pathname)
        if(mobile&&u.pathname==='/api/device'){
          const res=await route.fetch(),device=await res.json()
          // Both clients use loopback. Show the non-owner UI and use a real one-time code.
          device.mac=false
          return route.fulfill({response:res,json:device})
        }
        return route.continue()
      })
      const click=el=>el[mobile?'tap':'click']()
      const shot=async name=>{
        assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('#read,#addons-body,#composer,.widget,.addon-preview')].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.id||el.className)),[])
        if(process.env.SHOTS){
          mkdirSync(process.env.SHOTS,{recursive:true})
          await p.mouse.move(2,2)
          await p.locator('#notice').waitFor({state:'hidden'})
          await p.screenshot({path:join(process.env.SHOTS,'addons-'+name+'-'+width+'.png')})
        }
      }
      const panel=p.locator('#addons-panel'),plain=p.locator('#read [data-kind=sketch-x-notes2]'),card=p.locator('#read [data-kind=sketch-x-reading-progress]')
      const row=panel.locator('.addon-row').filter({hasText:'阅读进度'})
      const manager=async()=>{
        await click(p.locator('#more'))
        await click(p.locator('#addons-open'))
        await panel.locator('.addon-tools').first().waitFor()
      }
      await p.goto(mobile?url+'/#pair='+pairCode:url)
      if(!mobile)await click(p.locator('#join'))
      await p.locator('#status.ready').waitFor()
      const draft='接下来每天读多少页，能在一周内读完？'
      await p.fill('#input',draft)
      if(!mobile){
        await plain.getByText(/未安装/).waitFor()
        await manager()
        await click(panel.getByText('新建卡片'))
        await panel.getByLabel('组件名称').fill('读书摘记')
        await panel.getByLabel('组件 ID').fill('notes2')
        await panel.getByLabel('用途').fill('记录一本书和本次阅读的章节')
        await panel.locator('textarea').fill('书名: 小王子\n章节: 驯养')
        await panel.locator('.addon-preview').getByText('驯养').waitFor()
        await click(panel.getByText('创建并启用'))
        await plain.getByText('森林里的友谊').waitFor()
        await panel.locator('input[type=file]').setInputFiles(sample)
        await panel.getByText('确认安装').waitFor()
        assert.equal(await p.locator('iframe').count(),0)
        await shot('import')
        await click(panel.getByText('试运行'))
        const preview=panel.frameLocator('iframe')
        await preview.getByText('城市观察手记').waitFor()
        assert.equal(await preview.locator('#page').inputValue(),'86')
        assert(!requests.some(s=>s.startsWith('/api/progress')))
        await click(panel.getByText('确认安装'))
        await row.waitFor()
        await shot('manager')
        await click(row.getByText('预览'))
        const [download]=await Promise.all([p.waitForEvent('download'),click(panel.getByText('导出'))])
        assert.deepEqual(JSON.parse(readFileSync(await download.path(),'utf8')),JSON.parse(readFileSync(sample,'utf8')))
        await click(panel.getByText('返回列表'))
        await click(row.getByText('停用'))
        await card.getByText(/组件已停用/).waitFor()
        assert.match(await card.innerText(),/已读页数: 96/)
        assert.equal(await card.locator('.live-run').count(),0)
        await click(row.getByText('启用'))
        await card.locator('.live-run').waitFor()
        await click(panel.getByText('新建卡片'))
        await panel.getByLabel('组件名称').fill('随手记')
        await panel.locator('textarea').fill('事项\n时间\n备注：可补充')
        await panel.locator('.addon-preview').getByText('可补充').waitFor()
        await click(panel.getByText('创建并启用'))
        const easy=panel.locator('.addon-row').filter({hasText:'随手记'})
        assert.match(await easy.innerText(),/card-[a-z0-9]+/)
        await click(easy.getByText('预览'))
        await panel.locator('.addon-preview').getByText('时间').waitFor()
        await click(panel.getByText('返回列表'))
      }else{
        await manager()
        await row.waitFor()
        await panel.getByText('新建卡片').waitFor()
        await click(row.getByText('停用'))
        await card.getByText(/组件已停用/).waitFor()
        await click(row.getByText('启用'))
        await card.locator('.live-run').waitFor()
        await panel.locator('input[type=file]').setInputFiles(join(__dirname,'../examples/出行备忘.json'))
        await click(panel.getByText('确认安装'))
        await panel.locator('.addon-row').getByText('出行备忘').waitFor()
        await shot('manager')
      }
      await click(row.getByText('带入聊天'))
      assert.match(await p.inputValue('#input'),/sketch-x-reading-progress/)
      assert((await p.inputValue('#input')).endsWith('\n'+draft))
      await p.fill('#input',draft)
      await click(plain.locator('.addon-quote'))
      assert.match(await p.innerText('#quote-jump'),mobile?/读书摘记.*树木之间的语言/:/读书摘记.*森林里的友谊/)
      await click(p.locator('#quote-remove'))
      if(!mobile){
        await click(p.locator('#edit-components'))
        await click(plain.locator('.component-edit'))
        await p.locator('#component-form').getByLabel('章节').fill('树木之间的语言')
        await click(p.locator('#component-save'))
      }
      await plain.getByText('树木之间的语言').waitFor()
      const app=card.frameLocator('iframe'),page=app.locator('#page')
      assert.equal(await p.locator('iframe').count(),0)
      await click(card.locator('.live-run'))
      await app.getByText('树的秘密生活').waitFor()
      assert.equal(await page.inputValue(),mobile?'180':'96')
      if(!mobile){
        await page.fill('180')
        await card.locator('.live-result').getByText(/180.*60%/).waitFor()
        await click(card.getByText('保存进度'))
        await p.locator('#notice').getByText(/进度已保存/).waitFor()
        requests.length=0
        await p.reload()
        await card.locator('.live-run').waitFor()
        assert(!requests.some(s=>s.includes('live-frame')||s.startsWith('/api/addons/')||s.startsWith('/api/progress/')))
        await click(card.locator('.live-run'))
        assert.equal(await page.inputValue(),'180')
        await p.fill('#input',draft)
      }
      await card.locator('.live-result').getByText(/180.*60%/).waitFor()
      await click(card.getByText('带入追问'))
      assert.match(await p.innerText('#quote-jump'),/180.*60%/)
      assert.equal(await p.inputValue('#input'),draft)
      await p.locator('#input').blur()
      await shot('display')
      if(!mobile){
        const response=await p.request.post(url+'/api/pair',{headers:{'X-Crisp':'1',Origin:url},data:{}})
        pairCode=(await response.json()).code
        assert.match(pairCode,/^\d{8}$/)
      }
      assert.deepEqual(errors,[])
      await p.close()
      console.log('Addons OK',width)
    }
  }finally{server.kill();await browser?.close()}
}
main().catch(e=>{console.error(e.stack.slice(0,950));process.exitCode=1})
