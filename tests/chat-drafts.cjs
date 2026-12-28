// Same environment as chat-addons.cjs. The actual server and plugin registry use a fresh directory per screen.
const {chromium}=require('playwright-core')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const {join}=require('node:path')
const assert=require('node:assert/strict')

const fixture=String.raw`
import json,socket,sys,tempfile
from pathlib import Path
from aiohttp import web
sys.path.insert(0,'chat')
from server import Channel

def block(text,kind="sketch-draft"):
    fence=chr(96)*3
    return fence+kind+"\n"+text+"\n"+fence

def draft(version,caption):
    manifest = dict(id="reading-log",name="读书记录",version=version,description="翻页记录",
                    fields={"书名":"示例书","已读":"24"})
    html = """<!doctype html><html><body>
<strong id="book"></strong> <button>+1 页</button>
<script>
const {书名,已读}=window.crispLive.fields
let page=Number(已读)
function paint(){document.querySelector('#book').textContent='CAPTION · '+书名+' · '+page}
document.querySelector('button').onclick=()=>{page++;paint()}
paint()
</script></body></html>"""
    return block(json.dumps(manifest,ensure_ascii=False)+"\n---\n"+html.replace("CAPTION",caption))

async def ask(body,chat,rid):
    if body=="帮我做个可翻页的读书记录组件":
        return chat,draft("1.0.0","初稿")
    if "【调整组件" in body and "reading-log" in body and "1.0.0" in body and "加入本周标题" in body:
        return chat,draft("1.0.1","本周")
    if "sketch-x-reading-log" in body:
        used=block("书名: 山海记\n已读: 53","sketch-x-reading-log")
        plain=block(json.dumps(dict(id="memo",name="备忘",version="1.0.0",fields={"地点":"北馆入口"}),ensure_ascii=False))
        broken=block('{"id":oops}\n---\n<html><script>throw Error("invalid draft")</script></html>')
        return chat,"\n\n".join([used,plain,broken])
    raise AssertionError("Unexpected conversation turn")

with tempfile.TemporaryDirectory() as folder, socket.socket() as sock:
    sock.bind(('127.0.0.1',0))
    host,port=sock.getsockname()
    channel=Channel(Path(folder),host,port,host,ask=ask)
    web.run_app(channel.application(),sock=sock,print=lambda _:print(channel.url))
`

async function run(browser,width){
  const server=spawn(process.env.PYTHON||'python3',['-u','-B','-c',fixture],{cwd:join(__dirname,'..'),stdio:['ignore','pipe','inherit']})
  const mobile=width<500
  const p=await browser.newPage({viewport:{width,height:width===320?568:844},isMobile:mobile,hasTouch:mobile})
  const shot=async name=>{
    if(process.env.SHOTS)await p.screenshot({path:join(process.env.SHOTS,'draft-'+width+'-'+name+'.png')})
  }
  try{
    const [data]=await Promise.race([once(server.stdout,'data'),once(server,'exit')])
    const url=String(data).trim()
    assert.match(url,/^http:\/\/127\.0\.0\.1:\d+$/)
    const errors=[],writes=[],messages=[]
    p.setDefaultTimeout(8000)
    p.on('pageerror',e=>errors.push(e.message))
    await p.route('**/*',route=>{
      const req=route.request(),u=new URL(req.url())
      if(u.origin!==url){errors.push(u.origin);return route.abort()}
      if(req.method()==='POST'){
        if(u.pathname==='/api/messages')messages.push(req.postDataJSON().body)
        if(u.pathname.startsWith('/api/addons')||u.pathname.startsWith('/api/progress'))writes.push(u.pathname)
      }
      return route.continue()
    })
    const click=el=>el[mobile?'tap':'click']()
    const drafts=p.locator('#read .widget[data-kind=sketch-draft]')
    const first=drafts.nth(0),second=drafts.nth(1)
    const send=()=>click(p.locator('#send'))
    const fit=async()=>assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll(
      '#scroll,#read,#composer,.widget[data-kind=sketch-draft]'
    )].filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.id||n.className)),[])
    const preview=async(card,label)=>{
      if(!await card.locator('iframe').count())await click(card.getByRole('button',{name:/预览/}).first())
      const frame=card.frameLocator('iframe')
      await frame.getByText(label+' · 示例书 · 24').waitFor()
      await card.getByText('正在载入…').waitFor({state:'hidden'})
      await p.waitForTimeout(300)
      assert.equal(await frame.locator('html').evaluate(()=>window.origin),'null')
      await click(frame.getByRole('button',{name:'+1 页'}))
      await frame.getByText(label+' · 示例书 · 25').waitFor()
      await fit()
    }
    await p.goto(url)
    await click(p.locator('#join'))
    await p.locator('#status.ready').waitFor()
    await p.fill('#input','帮我做个可翻页的读书记录组件')
    await send()
    await first.waitFor()
    assert.equal(await p.locator('iframe').count(),0)
    await preview(first,'初稿')
    if(!mobile)await click(first.getByText('并排',{exact:true}))
    const revision='加入本周标题'
    await p.fill('#input',revision)
    await click(first.getByText('继续调整'))
    await p.locator('#quote-jump').waitFor()
    if(width!==390)await p.locator('.draft-follow input').check()
    await shot('adjust')
    assert.equal(await p.inputValue('#input'),revision)
    assert.equal(messages.length,1)
    await send()
    await second.waitFor()
    assert.match(messages[1],/【调整组件/)
    assert(!messages[1].includes('<script>'))
    if(width!==390)await second.locator('iframe').waitFor()
    else assert.equal(await second.locator('iframe').count(),0)
    if(!mobile)assert.equal(await second.locator('crisp-live[data-side]').count(),1)
    await preview(second,'本周')
    await click(second.getByText('试填',{exact:true}))
    await second.getByLabel('书名').fill('归来的燕子')
    await second.frameLocator('iframe').getByText('本周 · 归来的燕子 · 24').waitFor()
    if(!mobile)assert.equal(await second.locator('crisp-live[data-side]').count(),1)
    await shot('preview')
    await click(second.getByText('收起试填'))
    assert.deepEqual(writes,[])
    await click(second.getByText('收藏为组件'))
    await second.getByText(/已收藏/).first().waitFor()
    await p.mouse.move(2,2)
    await p.waitForTimeout(300)
    await shot('saved')
    assert.deepEqual(writes,['/api/addons'])
    await p.reload()
    await second.getByText(/已收藏/).first().waitFor()
    assert.equal(await p.locator('iframe').count(),0)
    if(width===320){
      await click(first.getByText('另存为组件'))
      await first.getByText('已收藏').waitFor()
      await second.getByText('已收藏').waitFor()
    }
    await click(p.locator('#more'))
    await click(p.locator('#addons-open'))
    const row=p.locator('#addons-panel .addon-row').filter({hasText:'读书记录'}).filter({hasText:'1.0.1'})
    assert.match(await row.innerText(),/1\.0\.1/)
    await click(row.getByText('带入聊天'))
    assert.match(await p.inputValue('#input'),/sketch-x-reading-log/)
    await send()
    const used=p.locator('#read [data-kind=sketch-x-reading-log]')
    await used.waitFor()
    await drafts.getByText('北馆入口',{exact:true}).waitFor()
    await drafts.getByText('请 Hermes 修复').waitFor()
    const plain=drafts.nth(2)
    await click(plain.getByText('试填',{exact:true}))
    await plain.getByLabel('地点').fill('新地点')
    await plain.getByText('新地点',{exact:true}).waitFor()
    assert.equal(await p.locator('iframe').count(),0)
    await click(used.locator('.live-run'))
    await used.frameLocator('iframe').getByText('本周 · 山海记 · 53').waitFor()
    assert.equal(await p.locator('iframe').count(),1)
    assert.equal(messages.length,3)
    assert.deepEqual(writes,Array(width===320?2:1).fill('/api/addons'))
    await fit()
    assert.deepEqual(errors,[])
    console.log('Drafts OK',width)
  }catch(e){await shot('error');throw e}
  finally{server.kill();await p.close()}
}

async function main(){
  const browser=await chromium.launch({executablePath:process.env.BROWSER})
  try{for(const width of [1280,390,320])await run(browser,width)}
  finally{await browser.close()}
}
main().catch(e=>{console.error(e.stack.slice(0,1000));process.exitCode=1})
