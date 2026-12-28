const {chromium}=require('playwright-core')
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path')
const base=path.resolve(process.argv[2])
;(async()=>{
  const b=await chromium.launch({executablePath:process.env.BROWSER})
  try{
    const p=await b.newPage({viewport:{width:1170,height:864},hasTouch:true,colorScheme:'light'})
    p.setDefaultTimeout(2400)
    const errors=[]
    p.on('pageerror',e=>errors.push(e.message))
    p.on('console',e=>{if(e.type()==='error') errors.push(e.text())})
    p.on('request',r=>{if(!/^(file|data|blob):/.test(r.url()))errors.push(r.url())})
    const view=async f=>{await p.goto('file://'+base+'/'+f+'.html');assert.deepEqual(errors,[])}
    const shot=async file=>{await p.waitForTimeout(150);await p.screenshot({path:base+'/'+file+'.png'})}
    const overflow=async()=>assert.deepEqual(await p.evaluate(()=>[...document.querySelectorAll('#app,#read,header,#sheet,.widget,.letter')].filter(n=>n.clientWidth>0&&n.scrollWidth>n.clientWidth+1).map(n=>n.className||n.id)),[])
    const count=async (sel,n)=>assert.equal(await p.locator(sel).count(),n)
    await view('inbox')
    await count('.letter',2);await count('.widget',3);await count('.kb-col',3);await count('.sketch-step',6)
    await overflow();await shot('desktop')
    await count('.sketch-timeline:visible',2);await count('.day-switch,.sketch-itinerary,.cs-it-tab',0)
    assert.match(await p.textContent('#read'),/完成调研小结/)
    await p.tap('#source')
    assert.equal(await p.textContent('#read pre'),fs.readFileSync('tests/report.md','utf8'))
    const [file]=await Promise.all([p.waitForEvent('download'),p.tap('#download')])
    assert.deepEqual(fs.readFileSync(await file.path()),fs.readFileSync('tests/report.md'))
    await p.tap('.letter:nth-child(2)')
    await count('.widget',0)
    assert.match(await p.textContent('#read'),/一条短回复/)
    await p.setViewportSize({width:375,height:812});await p.tap('#back')
    await p.tap('.letter');await count('.widget',3);await overflow()
    await view('report');await shot('phone')
    assert.equal(await p.isVisible('aside'),false)
    for(const width of [320,340,360,390,430,740,741,800,1150]){
      await p.setViewportSize({width,height:700});await overflow()
    }
    await p.tap('#theme');await shot('dark')
    await view('negative')
    assert.equal(await p.evaluate(()=>window.bad),undefined)
    await count('#read :is(img,a,.widget)',0);await count('#read pre',2)
    await view('message');await count('#read h1',1)
    assert.deepEqual(errors,[])
    console.log('Browser rendering, switching, security, export, widths 320–1170 passed')
  }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)})
