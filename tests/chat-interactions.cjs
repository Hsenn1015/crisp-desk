// Set PYTHON, NODE_PATH and BROWSER as for chat-library.cjs.
const {chromium} = require('playwright-core')
const {spawn} = require('node:child_process')
const {once} = require('node:events')
const {join} = require('node:path')
const assert = require('node:assert/strict')

// Serve the actual client and SQLite API locally. Only the agent is simulated.
const fixture = `
import socket, sys, tempfile
from pathlib import Path
from aiohttp import web
sys.path.insert(0, "chat")
from server import Channel

async def ask(body, chat, rid):
    return 'native-test', '已收到：' + body

with tempfile.TemporaryDirectory() as folder, socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    host, port = sock.getsockname()
    channel = Channel(Path(folder), host, port, host, ask=ask)
    with channel.db as db:
        for chat, title in [('a'*24, '调研记录'), ('b'*24, '另一段对话')]:
            db.execute("INSERT INTO chats(id,title) VALUES(?,?)", (chat, title))
            db.execute("INSERT INTO chat_state(chat) VALUES(?)", (chat,))
        for i in range(55):
            text = '蓝色雏菊' if i in (12,40) else '按日期拆开，逐项检查。'*7
            db.execute("INSERT INTO messages(chat,role,body,created,status) VALUES(?,'assistant',?,?,'done')",
                       ('a'*24, f'第{i+1}条：{text}', '2026-01-01T08:00:00Z'))
        report = ['另一段对话的正文'] + [f'段落{j} ' + ('青色星云' if j in (8,35) else '细节说明'*16) for j in range(50)]
        for day, topic in [('周一','参观展览'),('周二','天文观测')]:
            report.extend(['## '+day, chr(96)*3+'sketch-timeline'+chr(10)+'clock | 09:00 | '+topic+chr(10)+chr(96)*3])
        db.execute("INSERT INTO messages(chat,role,body,created,status) VALUES(?,'assistant',?,?,'done')",
                   ('b'*24, (chr(10)*2).join(report), '2026-01-02T08:00:00Z'))
    web.run_app(channel.application(), sock=sock, print=lambda _: print(channel.url))
`

async function main() {
  const service = spawn(process.env.PYTHON || 'python3',['-u','-B','-c',fixture],{
    cwd:join(__dirname,'..'),stdio:['ignore','pipe','inherit']
  })
  let browser
  try {
    const [data] = await Promise.race([once(service.stdout,'data'),once(service,'exit')])
    const url = String(data).trim()
    assert.match(url,/^http:\/\/127\.0\.0\.1:\d+$/)
    browser = await chromium.launch({executablePath:process.env.BROWSER})
    const errors = []
    async function login(mobile) {
      const p = await browser.newPage({viewport:{width:mobile?390:1460,height:844},
        isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'})
      p.setDefaultTimeout(8000)
      p.on('pageerror',e=>errors.push(e.message))
      await p.goto(url+'/?chat='+(mobile?'b':'a').repeat(24))
      await p.click('#join')
      await p.waitForSelector('#status.ready')
      return p
    }
    const mac = await login(false)
    const row = name=>mac.locator('.chat-row .chat').filter({hasText:name})
    const a = row('调研记录'), b = row('另一段对话')
    const scroll = mac.locator('#scroll')
    const position = await scroll.evaluate(el=>{
      el.scrollTop = 240
      return el.scrollTop
    })
    assert.equal(position,240)
    async function checkPosition() {
      await mac.waitForSelector('#status.ready')
      await mac.waitForFunction(y=>Math.abs(document.getElementById('scroll').scrollTop-y)<=2,position)
    }
    await a.click()
    await checkPosition()
    await b.click()
    await mac.locator('#read').getByText('另一段对话的正文').waitFor()
    await scroll.evaluate(el=>{el.scrollTop=el.scrollHeight})
    await a.click()
    await checkPosition()

    // A DOM match alone is insufficient. Both hits are far from the last message.
    await b.click()
    await mac.locator('#read .day-switch').waitFor()
    assert.ok(await scroll.evaluate(el=>el.scrollHeight-el.scrollTop-el.clientHeight<2),'Lost end of long report')
    await mac.fill('#query','青色星云')
    await b.click()
    for (const n of [8,35]) {
      if (n===35) await mac.click('#find-next')
      await mac.waitForFunction(n=>{
        const frame=document.getElementById('scroll').getBoundingClientRect()
        const r=[...document.querySelectorAll('#read p')].find(el=>el.textContent.includes('段落'+n+' 青色星云')).getBoundingClientRect()
        return r.top>=frame.top && r.bottom<=frame.bottom
      },n)
    }
    await mac.fill('#query','天文观测')
    await b.click()
    await mac.locator('.day-panel.is-current').getByText('天文观测').waitFor()
    await mac.fill('#query','蓝色雏菊')
    await b.waitFor({state:'hidden'})
    await a.click()
    async function visibleHit(exclude) {
      const result = await mac.waitForFunction(previous=>{
        const frame = document.getElementById('scroll').getBoundingClientRect()
        for (const el of document.querySelectorAll('#read .bubble')) {
          if (!el.textContent.includes('蓝色雏菊') || el.textContent===previous) continue
          const r = el.getBoundingClientRect()
          if (r.height && r.top>=frame.top && r.bottom<=frame.bottom) return el.textContent
        }
      },exclude)
      return result.jsonValue()
    }
    const first = await visibleHit(null)
    await mac.click('#find-next')
    assert.notEqual(await visibleHit(first),first)
    await mac.fill('#query','')

    // Let A commit once, but drop its HTTP acknowledgment before the browser sees it.
    const receipts = [], sent = []
    let accepted
    mac.on('response',res=>{
      if (res.url()===url+'/api/receipt' && res.request().method()==='POST' && res.ok())
        receipts.push(res.request().postDataJSON().request_id)
    })
    await mac.route('**/api/messages',async route=>{
      const payload = route.request().postDataJSON()
      if (payload.body==='模拟A') {
        sent.push(payload.request_id)
        if (sent.length===1) {
          accepted = (await route.fetch()).status()
          return route.abort()
        }
      }
      return route.continue()
    })
    async function post(text) {
      await mac.fill('#input',text)
      await mac.click('#send')
    }
    await Promise.all([mac.waitForEvent('requestfailed',req=>req.url()===url+'/api/messages'),post('模拟A')])
    assert.equal(accepted,202)
    await mac.waitForSelector('#input:enabled')
    await b.click()
    await mac.locator('#read').getByText('另一段对话的正文').waitFor()
    await post('模拟B')
    await mac.locator('#read').getByText('已收到：模拟B').waitFor()
    await a.click()
    const replies = mac.locator('#read .assistant').filter({hasText:'已收到：模拟A'})
    await replies.first().waitFor()
    await mac.waitForFunction(()=>document.getElementById('input').value==='')
    assert.equal(await replies.count(),1)
    assert.equal(await mac.locator('#read .user').filter({hasText:'模拟A'}).count(),1)
    assert.equal(sent.length,1)
    assert.ok(receipts.includes(sent[0]),'Missing receipt check for A')

    async function newInFolder(name) {
      await mac.click('#add-folder')
      await mac.fill('#edit-dialog input',name)
      await mac.click('#edit-dialog [type=submit]')
      await mac.waitForSelector('#edit-dialog',{state:'hidden'})
      await mac.click('#new-chat')
      assert.equal(await mac.textContent('#scope span'),name)
    }
    await newInFolder('规划')
    await mac.fill('#input','规划草稿')
    await newInFolder('生活')
    assert.equal(await mac.inputValue('#input'),'')
    await mac.fill('#input','生活草稿')
    await mac.click('#scope')
    await mac.locator('#scope-menu').getByText('规划',{exact:true}).click()
    await mac.click('#new-chat')
    assert.equal(await mac.inputValue('#input'),'规划草稿')

    const phone = await login(true)
    assert.equal(await phone.isVisible('#chat-name'),true)
    assert.equal(await phone.textContent('#chat-name'),'另一段对话')
    const posts = []
    phone.on('request',req=>{
      if (req.url()===url+'/api/messages') posts.push(req.postDataJSON().body)
    })
    await phone.fill('#input','第一行')
    await phone.press('#input','Enter')
    assert.equal(await phone.inputValue('#input'),'第一行\n')
    assert.equal(posts.length,0)
    await phone.keyboard.insertText('第二行')
    await phone.tap('#send')
    await phone.locator('#read .assistant').filter({hasText:'已收到：第一行'}).waitFor()
    assert.deepEqual(posts,['第一行\n第二行'])
    assert.deepEqual(errors,[])
    console.log('Reading position, search jumps, lost ACK, folder drafts and mobile input passed')
  } finally {
    service.kill()
    await browser?.close()
  }
}
main().catch(e=>{console.error(e);process.exitCode=1})
