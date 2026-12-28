// As in chat-ui.cjs, set NODE_PATH and BROWSER. PYTHON must have the chat dependencies.
const {chromium} = require('playwright-core')
const {spawn} = require('node:child_process')
const {once} = require('node:events')
const {join} = require('node:path')
const assert = require('node:assert/strict')

// Exercise the real migration, login, routes and polling. Only the agent is offline.
const fixture = `
import socket, sqlite3, sys, tempfile
from pathlib import Path
from aiohttp import web
sys.path.insert(0, "chat")
from server import Channel

async def ask(body, chat, rid):
    assert chat == 'a'*24
    return 'native-test', '已收到：' + body

with tempfile.TemporaryDirectory() as folder, socket.socket() as sock:
    state = Path(folder)
    db = sqlite3.connect(state / 'chat.sqlite3')
    db.executescript("""
        CREATE TABLE chats (id TEXT PRIMARY KEY, title TEXT, session TEXT);
        CREATE TABLE messages (id INTEGER PRIMARY KEY, chat TEXT, role TEXT, body TEXT,
                               created TEXT, status TEXT, request_id TEXT UNIQUE);
    """)
    db.executemany("INSERT INTO chats VALUES(?,?,?)", [
        ('a'*24, '原始调研记录', 'original'), ('b'*24, '另一段对话', 'other')])
    db.executemany("INSERT INTO messages VALUES(NULL,?,?,?,?,'done',NULL)", [
        ('a'*24, 'user', '独角鲸样本', '2026-01-01T08:00:00Z'),
        ('a'*24, 'assistant', Path('tests/report.md').read_text(), '2026-01-01T08:01:00Z'),
        ('b'*24, 'assistant', '这是一段新对话', '2026-01-02T08:00:00Z')])
    db.commit()
    db.close()
    sock.bind(('127.0.0.1', 0))
    host, port = sock.getsockname()
    channel = Channel(state, host, port, host, ask=ask)
    web.run_app(channel.application(), sock=sock, print=lambda _: print(channel.url))
`

async function main() {
  const service = spawn(process.env.PYTHON || 'python3', ['-u','-B','-c',fixture], {
    cwd:join(__dirname,'..'), stdio:['ignore','pipe','inherit']
  })
  let browser
  try {
    const [data] = await Promise.race([once(service.stdout,'data'),once(service,'exit')])
    const url = String(data).trim()
    assert.match(url,/^http:\/\/127\.0\.0\.1:\d+$/)
    browser = await chromium.launch({executablePath:process.env.BROWSER})
    const errors = []
    async function login(width) {
      const p = await browser.newPage({viewport:{width,height:900},serviceWorkers:'block',
        isMobile:width<740,hasTouch:width<740})
      p.on('pageerror',e=>errors.push(e.message))
      p.setDefaultTimeout(8000)
      // Start the phone on the other chat so opening the archive is explicit.
      await p.goto(url+'/?chat='+(width<740?'b':'a').repeat(24))
      await p.click('#join')
      await p.waitForSelector(width<740?'#status.ready':'.message.rich .sketch-step')
      return p
    }
    const mac = await login(1720)
    const report = mac.locator('.message.rich .bubble')
    const width = async ()=>(await report.boundingBox()).width
    const font = ()=>report.locator('p').first().evaluate(p=>getComputedStyle(p).fontSize)
    const initial = await font()
    assert.ok(await width()>760)
    await mac.click('#appearance')
    await mac.click('#width-preset [data-width="760"]')
    await mac.waitForFunction(()=>document.querySelector('.rich .bubble').offsetWidth<=761)
    await mac.click('#width-preset [data-width="full"]')
    await mac.locator('#font-size').press('End')
    await mac.keyboard.press('Escape')
    await mac.waitForSelector('#appearance-panel',{state:'hidden'})
    const full = await width(), adjusted = await font()
    assert.ok(full>1040)
    assert.notEqual(adjusted,initial)
    await mac.reload()
    await mac.waitForSelector('.message.rich .sketch-step')
    assert.equal(await font(),adjusted)
    assert.equal(await width(),full)
    await mac.click('#sidebar-toggle')
    await mac.waitForFunction(w=>document.querySelector('.rich .bubble').clientWidth>w,full)
    await mac.click('#sidebar-toggle')
    await mac.locator('#divider').press('ArrowRight')
    assert.equal(await width(),full-12)
    await mac.dblclick('#divider')
    assert.equal(await width(),full)
    await mac.click('#appearance')
    await mac.click('[data-value=dark]')
    await mac.click('[data-value=paper]')
    await mac.click('[data-value=compact]')
    await mac.uncheck('#previews')
    assert.equal(await report.evaluate(el=>getComputedStyle(el).borderWidth),'0px')
    assert.equal(await mac.locator('.chat-preview').first().isVisible(),false)
    assert.ok(await mac.locator('body.theme-dark').count())
    await mac.click('#reset-appearance')
    await mac.keyboard.press('Escape')
    assert.equal(await width(),1040)

    const title = '研究小结', folder = '阅读计划'
    const rows = p=>p.locator('.chat-row')
    const row = (p,name=title)=>rows(p).filter({hasText:name})
    const scope = async (p,name)=>{
      await p.click('#scope')
      await p.locator('#scope-menu').getByText(name,{exact:false}).first().click()
    }
    const action = async (p,key,name)=>{
      const current = row(p,name)
      if (p===mac) await current.hover()
      await current.locator('.row-more').click()
      await p.click('#row-menu button[data-action="'+key+'"]')
    }
    const edit = async (p,value)=>{
      if(value) await p.fill('#edit-dialog input',value)
      await p.click('#edit-dialog [type=submit]')
      await p.waitForSelector('#edit-dialog',{state:'hidden'})
    }
    await mac.fill('#query','独角鲸样本')
    await row(mac,'另一段对话').waitFor({state:'hidden'})
    await row(mac,'原始调研记录').waitFor()
    await mac.fill('#query','')
    await row(mac,'另一段对话').waitFor()
    await action(mac,'rename','原始调研记录')
    await edit(mac,title)
    await action(mac,'pin')
    await rows(mac).first().filter({hasText:title}).waitFor()
    await mac.click('#add-folder')
    await edit(mac,folder)
    await scope(mac,'全部聊天')
    await action(mac,'move')
    await mac.locator('#move-dialog').getByText(folder).click()
    await mac.waitForSelector('#move-dialog',{state:'hidden'})
    await scope(mac,folder)
    await row(mac).waitFor()
    assert.equal(await rows(mac).count(),1)
    await action(mac,'archive')
    await row(mac).waitFor({state:'hidden'})
    await scope(mac,'全部聊天')
    assert.equal(await row(mac).count(),0)

    const phone = await login(390)
    await phone.click('#previous')
    await scope(phone,'已归档')
    await action(phone,'unarchive')
    await row(phone).waitFor({state:'hidden'})
    await scope(phone,folder)
    await action(phone,'trash')
    await edit(phone)
    await row(phone).waitFor({state:'hidden'})
    await scope(phone,'回收站')
    await action(phone,'restore')
    await row(phone).waitFor({state:'hidden'})
    await scope(phone,folder)
    await row(phone).locator('.chat').click()
    await phone.waitForSelector('.message.rich .sketch-step')
    await phone.fill('#input','继续')
    await phone.click('#send')
    await phone.locator('#read').getByText('已收到：继续').waitFor()
    await mac.reload()
    await row(mac).locator('.chat').click()
    await mac.locator('#read').getByText('已收到：继续').waitFor()
    assert.equal(await mac.locator('#read .message').count(),4)
    await mac.click('#select-chats')
    await mac.locator('#batch').getByText('全选',{exact:true}).click()
    await mac.click('#batch [data-action=move]')
    await mac.locator('#move-dialog').getByText(folder).click()
    await mac.locator('#batch').waitFor({state:'hidden'})
    await scope(mac,folder)
    assert.equal(await rows(mac).count(),2)
    await mac.click('#select-chats')
    await mac.locator('#batch').getByText('全选',{exact:true}).click()
    await mac.click('#batch [data-action=move]')
    await mac.locator('#move-dialog').getByText(folder).click()
    await mac.locator('#batch').waitFor({state:'hidden'})
    await mac.click('#select-chats')
    await mac.fill('#query','独角鲸')
    await row(mac,'另一段对话').waitFor({state:'hidden'})
    await mac.locator('#batch').getByText('全选',{exact:true}).click()
    await mac.click('#batch [data-action=trash]')
    await edit(mac)
    await scope(mac,folder)
    await row(mac,'另一段对话').waitFor()
    assert.equal(await rows(mac).count(),1)
    await scope(mac,'回收站')
    await row(mac).locator('.chat').click()
    await mac.waitForSelector('#trash-banner')
    assert.equal(await mac.isVisible('#composer'),false)
    await mac.click('#restore-chat')
    await mac.waitForSelector('#input:enabled')
    await scope(mac,folder)
    await mac.click('#scope')
    await mac.getByLabel('删除分类 '+folder).click()
    await edit(mac)
    await scope(mac,'未分类')
    assert.equal(await rows(mac).count(),2)
    for (const w of [320,390,740,741,1024,1600]) {
      await mac.setViewportSize({width:w,height:800})
      await mac.click('#appearance')
      await mac.locator('#font-size').press('End')
      await mac.keyboard.press('Escape')
      const over = await mac.evaluate(()=>[...document.querySelectorAll('#desk,main,#read,.bubble,#bottom')]
        .filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.id || el.className))
      assert.deepEqual(over,[])
    }
    assert.deepEqual(errors,[])
    console.log('Legacy chat, appearance, full-text search, pin, folders, archive, trash, restore and cross-device follow-up passed')
  } finally {
    service.kill()
    await browser?.close()
  }
}
main().catch(err=>{console.error(err);process.exitCode=1})
