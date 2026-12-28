// Use the same PYTHON, NODE_PATH and BROWSER as chat-interactions.cjs.
const {chromium} = require('playwright-core')
const {spawn} = require('node:child_process')
const {once} = require('node:events')
const {readFileSync} = require('node:fs')
const {join} = require('node:path')
const assert = require('node:assert/strict')

const fixture = `
import os, socket, sys, tempfile
from pathlib import Path
from aiohttp import web
sys.path.insert(0, "chat")
from server import Channel

async def ask(*args):
    raise AssertionError("Editing must not call the agent")

with tempfile.TemporaryDirectory() as folder, socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    host, port = sock.getsockname()
    channel = Channel(Path(folder), host, port, host, ask=ask)
    with channel.db as db:
        db.execute("INSERT INTO chats(id,title) VALUES(?,?)", ('a'*24, '组件测试'))
        db.execute("INSERT INTO chat_state(chat) VALUES(?)", ('a'*24,))
        db.execute("INSERT INTO messages(chat,role,body,created,status) VALUES(?,'assistant',?,?,'done')",
                   ('a'*24, Path('references/components.md').read_text()+os.environ['EXTRA'], '2026-01-01T08:00:00Z'))
    web.run_app(channel.application(), sock=sock, print=lambda _: print(channel.url))
`

async function main() {
  const root = join(__dirname,'..')
  const extra = '\n\n```sketch-row\n@style: w=540\n=== sketch-text\n\n@style: radius=lg\n- [ ] 排队\n=== sketch-text\n- [ ] 排队\n```'
  const original = readFileSync(join(root,'references/components.md'),'utf8')+extra
  const service = spawn(process.env.PYTHON || 'python3',['-u','-B','-c',fixture],{
    cwd:root,stdio:['ignore','pipe','inherit'],env:{...process.env,EXTRA:extra}
  })
  let browser
  try {
    const [data] = await Promise.race([once(service.stdout,'data'),once(service,'exit')])
    const url = String(data).trim(), chat = 'a'.repeat(24)
    assert.match(url,/^http:\/\/127\.0\.0\.1:\d+$/)
    browser = await chromium.launch({executablePath:process.env.BROWSER})
    const errors = [], vinyl = '#read [data-kind=sketch-vinyl]'
    const title = vinyl+' .sketch-vinyl-title'
    async function login(mobile) {
      const p = await browser.newPage({viewport:{width:mobile?390:1460,height:844},
        isMobile:mobile,hasTouch:mobile,serviceWorkers:'block'})
      p.setDefaultTimeout(12000)
      p.on('pageerror',e=>errors.push(e.message))
      p.on('request',req=>{if(req.url()===url+'/api/messages') errors.push('Unexpected send')})
      await p.goto(url+'/?chat='+chat)
      await p.click('#join')
      await p.waitForSelector(title)
      return p
    }
    const phone = await login(true), mac = await login(false)
    for (const icon of [phone.locator('#edit-components use'),mac.locator(vinyl+' .component-edit use')]) {
      assert.ok(await icon.evaluate(el=>el.getBBox().width>0),'The edit pencil should be visible')
    }
    const rail = mac.locator('#read [data-kind=sketch-transit][data-block]')
    assert.equal((await rail.boundingBox()).width,460)
    assert.deepEqual(await rail.locator('.trip-time').allTextContents(),['08:30','10:00'])
    await rail.hover()
    const date = await rail.locator('.trip-head .trip-muted').boundingBox()
    const pencil = rail.locator('.component-edit')
    assert.ok(date.x+date.width <= (await pencil.boundingBox()).x)
    await pencil.click()
    assert.equal(await mac.locator('#component-form').getByText('出发',{exact:true}).count(),1)
    await mac.click('#component-cancel')
    const oldTitle = await mac.textContent(title), newTitle = '夜航 · 改版试听'
    async function edits() {
      const res = await mac.request.get(url+'/api/chats/'+chat,{headers:{'X-Crisp':'1'}})
      const {messages} = await res.json()
      assert.equal(messages.length,1)
      assert.equal(messages[0].body,original)
      return Object.values(messages[0].edits || {})
    }
    async function editTitle(resize=false) {
      await mac.hover(vinyl)
      await mac.click(vinyl+' .component-edit')
      if (resize) {
        await mac.fill('#component-width','480')
        await mac.fill('#component-height','220')
        await mac.selectOption('#component-align','center')
      }
      await mac.click('#component-code')
      const text = await mac.inputValue('#component-source')
      assert.ok(text.includes(oldTitle))
      await mac.fill('#component-source',text.replace(oldTitle,newTitle))
    }
    // In reading mode ordinary card actions must still work.
    await mac.click('#read .sketch-flip')
    await mac.waitForSelector('#read .sketch-flip.is-flipped')
    await mac.click(title)
    await mac.waitForSelector(vinyl+' .is-playing')
    await mac.click(title)
    await editTitle()
    await mac.click('#component-cancel')
    assert.equal(await mac.textContent(title),oldTitle)
    assert.deepEqual(await edits(),[])

    await editTitle(true)
    await mac.click('#component-save')
    await mac.waitForSelector('#component-editor',{state:'hidden'})
    const saved = await edits()
    assert.equal(saved.length,1)
    assert.ok(saved[0].includes(newTitle))
    await mac.reload()
    await mac.locator(title).filter({hasText:newTitle}).waitFor()
    const size = await mac.locator(vinyl).boundingBox()
    assert.ok(Math.abs(size.width-480)<=1 && Math.abs(size.height-220)<=1,JSON.stringify(size))
    const bubble = await mac.locator('#read .bubble').boundingBox()
    assert.ok(Math.abs(size.x+size.width/2-bubble.x-bubble.width/2)<1)

    // The other browser must pick up the edit without a reload or a new reply.
    await phone.bringToFront()
    await phone.locator(title).filter({hasText:newTitle}).waitFor()
    assert.ok((await phone.locator(vinyl).boundingBox()).width<=390)
    await phone.tap('#edit-components')
    await phone.tap(vinyl+' .component-edit')
    await phone.waitForSelector('#component-editor')
    assert.deepEqual(await phone.evaluate(()=>[...document.querySelectorAll('#component-editor,#read,.bubble')]
      .filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.id||el.className)),[])
    await phone.tap('#component-reset')
    await phone.tap('#component-save')
    await phone.waitForSelector('#component-editor',{state:'hidden'})
    assert.deepEqual(await edits(),[])
    await mac.bringToFront()
    await mac.locator(title).filter({hasText:oldTitle}).waitFor()
    const record = mac.locator(vinyl)
    await mac.click(title)
    await mac.waitForSelector(vinyl+' .is-playing')
    await record.hover()
    const corner = record.locator('[data-resize=wh]')
    assert.equal(await corner.count(),1,'The message itself needs a resize handle')
    const drag=async (grip,dx,dy,cancel=false)=>{
      const r=await grip.boundingBox(), x=r.x+r.width/2, y=r.y+r.height/2
      await mac.mouse.move(x,y)
      await mac.mouse.down()
      await mac.mouse.move(x+dx,y+dy,{steps:6})
      if(cancel) await mac.keyboard.press('Escape')
      await mac.mouse.up()
    }
    const start=await record.boundingBox()
    await drag(corner,-48,33,true)
    assert.deepEqual(await edits(),[])
    assert.equal((await record.boundingBox()).width,start.width)
    const changes=[]
    mac.on('request',req=>{if(req.url()===url+'/api/component') changes.push(req.postDataJSON())})
    await drag(corner,-90,36)
    await phone.waitForSelector(vinyl+'.cs-st-has-h')
    assert.equal(changes.length,1)
    assert.equal(await mac.isVisible('#component-editor'),false)
    assert.equal((await record.boundingBox()).width,start.width-90)
    assert.ok(Math.abs((await record.boundingBox()).height-start.height-36)<1)
    assert.equal(await record.locator('.is-playing').count(),1)
    await record.hover()
    const settled=mac.waitForResponse(r=>r.url().includes('/api/chats/')&&r.ok())
    await drag(record.locator('[data-resize=w]'),-45,0)
    await settled
    assert.equal(changes.length,2)
    assert.ok((await edits())[0].includes('w=485'))
    assert.equal(await record.locator('.is-playing').count(),1)
    await mac.route('**/api/component',r=>r.fulfill({status:409,json:{error:'版本冲突'}}),{times:1})
    await drag(corner,-58,19)
    await mac.locator('#notice').filter({hasText:'版本冲突'}).waitFor()
    assert.equal((await record.boundingBox()).width,485)
    await mac.click('#edit-components')
    await mac.click('#read .sketch-flip')
    assert.equal(await mac.isVisible('#component-editor'),false)
    const packing=mac.locator('#read .sketch-packing')
    await packing.locator('button.trip-todo').evaluateAll(rows=>{rows[0].click(); rows[1].click()})
    await packing.locator('button.trip-packed').nth(1).waitFor()
    await mac.click('#read .trip-cost button.trip-estimate')
    await mac.waitForSelector('#read .trip-cost button.trip-paid')
    await mac.locator('#read button.cs-gt-bar').nth(1).click()
    await mac.locator('#read .cs-gt-bar-pct').filter({hasText:'75%'}).waitFor()
    await mac.click('#read .cs-gt-milestone')
    await mac.waitForSelector('#read .cs-gt-milestone.is-done')
    await mac.locator('#read .desk-task input').last().click()
    await mac.waitForSelector('#read .desk-task input:checked')
    assert.ok((await edits()).some(s=>s.includes('radius=lg\n- [ ] 排队\n=== sketch-text\n- [x] 排队')))
    await phone.bringToFront()
    await phone.waitForSelector('#read .desk-task input:checked')
    assert.equal(await phone.locator('#read button.trip-packed').count(),2)
    await phone.tap('#edit-components')
    const touchCard=phone.locator(vinyl)
    await touchCard.evaluate(el=>el.scrollIntoView({block:'center'}))
    const grip=touchCard.locator('[data-resize=h]')
    const pt=await grip.boundingBox()
    const session=await phone.context().newCDPSession(phone)
    const touch=(type,dy=0)=>session.send('Input.dispatchTouchEvent',{type,
      touchPoints:type==='touchEnd'?[]:[{x:pt.x+pt.width/2,y:pt.y+pt.height/2+dy}]})
    const response=phone.waitForResponse(r=>r.url().endsWith('/api/component'))
    await touch('touchStart')
    await touch('touchMove',50)
    await touch('touchEnd')
    assert.ok((await response).ok())
    const result=(await edits()).find(text=>text.includes(oldTitle))
    assert.ok(result.includes('w=485') && result.includes('h='+Math.round(start.height+86)),result.slice(0,60))
    assert.equal(await phone.isVisible('#component-editor'),false)
    await phone.reload()
    await phone.waitForSelector('#read .desk-task input:checked')
    assert.equal(await phone.locator('#read .cs-gt-milestone.is-done').count(),1)
    assert.deepEqual(errors,[])
    console.log('Inline mouse and touch resize, conflict, cancel, tasks, budget, packing, Gantt, state, original and two-way sync passed')
  } finally {
    service.kill()
    await browser?.close()
  }
}
main().catch(e=>{console.error(e);process.exitCode=1})
