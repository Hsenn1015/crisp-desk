// Real HTTP headers, throwaway data and no model calls. Same environment as chat-components.cjs.
const {chromium}=require('playwright-core')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const assert=require('node:assert/strict')
const {join}=require('node:path')
const fixture=`
import os,socket,sys,tempfile
from pathlib import Path
from aiohttp import web
sys.path.insert(0,'chat')
from server import Channel
with tempfile.TemporaryDirectory() as directory, socket.socket() as sock:
    sock.bind(('127.0.0.1',0))
    host,port=sock.getsockname()
    channel=Channel(Path(directory),host,port,host)
    channel.live.mkdir()
    probe='<html><body><button onclick="crispLive.report(this.innerText)">本地示例</button></body></html>'
    asset=os.getenv('LIVE_DEMO')
    if asset:
        for ext in ('.json','.webp'):
            meta=Path(asset).with_name('g190'+ext)
            if meta.exists(): (channel.live/('sample'+ext)).write_bytes(meta.read_bytes())
    (channel.live/'sample.html').write_text(Path(asset).read_text() if asset else probe)
    msg=Path('references/components.md').read_text().split('## 交互实验')[1].split('\\n',1)[1]
    fence=chr(96)*3
    msg+='\\n'+fence+'sketch-live\\n@asset: sample\\n'+fence
    with channel.db as db:
        db.execute("INSERT INTO chats(id,title) VALUES(?,?)",('a'*24,'Live 测试'))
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
    browser=await chromium.launch({executablePath:process.env.BROWSER,args:['--enable-unsafe-swiftshader']})
    for(const width of [1280,390,320]){
      const mobile=width<500
      const height=width===320&&process.env.LIVE_DEMO?568:860
      const p=await browser.newPage({viewport:{width,height},isMobile:mobile,hasTouch:mobile})
      p.setDefaultTimeout(5500)
      const errors=[],requests=[]
      p.on('pageerror',e=>errors.push(e.message))
      p.on('console',msg=>{if(msg.type()==='error')console.log(msg.text().slice(0,240))})
      await p.route('**/*',route=>{
        const r=route.request(),path=new URL(r.url()).pathname
        if(new URL(r.url()).origin!==url||path==='/api/messages'){errors.push(path);return route.abort()}
        requests.push(path)
        return route.continue()
      })
      const click=l=>l[mobile?'tap':'click']()
      await p.goto(url)
      await click(p.locator('#join'))
      const card=p.locator('crisp-live').first(),other=p.locator('crisp-live').last()
      await card.waitFor()
      assert.equal(await p.locator('crisp-live').count(),2)
      assert(!requests.some(s=>s.startsWith('/api/live/')||s.includes('live-frame')))
      await click(card.locator('.live-run'))
      const frame=card.frameLocator('iframe')
      await frame.locator('#pages').waitFor()
      await frame.locator('#pages').fill('25')
      await card.getByText(/175/).waitFor()
      assert.equal(await frame.locator('html').evaluate(()=>window.origin),'null')
      await p.fill('#input','保留草稿')
      await click(card.getByText('带入追问'))
      assert.match(await p.innerText('#quote-jump'),/175/)
      assert.equal(await p.inputValue('#input'),'保留草稿')
      await frame.locator('#pages').fill('20')
      await card.getByText(/140/).waitFor()
      await click(card.getByText('带入追问'))
      assert.match(await p.innerText('#quote-jump'),/140/)
      assert.doesNotMatch(await p.innerText('#quote-jump'),/175/)
      await click(p.locator('#quote-remove'))
      assert.equal(await p.inputValue('#input'),'保留草稿')
      await p.locator('#input').blur()
      if(!mobile){
        // A saved card width must not expand the popover over the conversation.
        await card.evaluate(el=>applyComponentStyle(el.parentElement,{w:'560',h:'360',scale:'1.15'}))
        const original=await card.boundingBox()
        await click(card.getByText('并排'))
        assert(await card.evaluate(el=>el.matches('[data-side]:popover-open')))
        const input=await p.locator('#input').boundingBox()
        assert(input.x+input.width<=(await card.boundingBox()).x)
        await click(card.getByText('带入追问'))
        await click(p.locator('#quote-remove'))
        await click(card.getByText('收起'))
        assert.equal((await card.boundingBox()).width,original.width)
        assert.equal((await card.boundingBox()).height,original.height)
      }
      await click(card.getByText('放大'))
      assert.equal(await frame.locator('#pages').inputValue(),'20')
      await click(card.getByText('收起'))
      await click(card.getByLabel('更多操作'))
      await click(card.getByText('重新开始'))
      await card.getByText(/70/).waitFor()
      await click(card.getByLabel('更多操作'))
      await click(card.getByText('停止'))
      assert.equal(await card.locator('iframe').count(),0)
      await click(other.locator('.live-run'))
      const app=other.frameLocator('iframe')
      if(process.env.LIVE_DEMO){
        await app.locator('#view').waitFor({timeout:15000})
        await app.locator('#loading').waitFor({state:'hidden',timeout:20000})
        assert(await other.evaluate(card=>card.getBoundingClientRect().bottom<=card.closest('#scroll').getBoundingClientRect().bottom+1),'Controls should fit above composer')
        if(mobile){
          await other.locator('.live-result').getByText(/分解.*内胆/).waitFor()
          await click(app.locator('#mode-cut'))
          await other.locator('.live-result').getByText(/火焰示意/).waitFor()
        }else await click(app.locator('#flame'))
        await click(app.locator('#mode-cut'))
        await other.locator('.live-result').getByText(/火焰示意/).waitFor()
        await other.getByText('保存进度').waitFor()
        assert(await other.evaluate(el=>el.offsetHeight<=el.closest('#scroll').clientHeight),'Save and quote should fit together')
        await click(app.locator('#mode-split'))
        await p.waitForTimeout(750)
        if(!mobile)await click(app.locator('#cup'))
        await other.locator('.live-result').getByText(/内胆/).waitFor()
        await click(other.getByText('保存进度'))
        await p.locator('#notice').getByText(/进度已保存/).waitFor()
        await p.reload()
        await click(other.locator('.live-run'))
        await other.locator('.live-result').getByText(/分解.*内胆/).waitFor({timeout:15000})
        await p.waitForTimeout(900)
        if(process.env.SHOTS)await p.screenshot({path:join(process.env.SHOTS,width+'.png')})
      }else{
        await click(app.getByText('本地示例'))
        await other.locator('.live-result').getByText('本地示例').waitFor()
        await app.locator('body').evaluate(()=>window.crispLive.report('当前选择'.repeat(80)))
        const summary=other.locator('.live-result span')
        await other.locator('.live-result').getByText('当前选择'.repeat(60),{exact:true}).waitFor()
        assert(await summary.evaluate(el=>el.scrollHeight<=el.clientHeight || getComputedStyle(el).overflowY==='auto'))
      }
      assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('#scroll,#read,crisp-live')].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.tagName)),[])
      assert.deepEqual(errors,[])
      await p.close()
      console.log('Live OK',width)
    }
  } finally {server.kill();await browser?.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1})
