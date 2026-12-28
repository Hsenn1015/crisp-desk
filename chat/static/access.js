'use strict'
const $ = s => document.querySelector(s)
const form = $('form')
const handoff = new URLSearchParams(location.hash.slice(1)).get('pair')
if (location.hash) history.replaceState(null,'',location.pathname + location.search)
async function api(path, data) {
  const opts = {headers:{'X-Crisp':'1'}, cache:'no-store'}
  if (data) {
    opts.method='POST'
    opts.headers['Content-Type']='application/json'
    opts.body=JSON.stringify(data)
  }
  const response = await fetch('/api/'+path,opts)
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || '连接失败，请重试。')
  return result
}
async function run(action) {
  $('#error').textContent=''
  for (const b of document.querySelectorAll('button')) b.disabled=true
  try {await action()}
  catch(e){$('#error').textContent=e instanceof TypeError?'无法连接聊天服务，请检查网络和服务状态。':e.message}
  finally {for(const b of document.querySelectorAll('button')) b.disabled=false}
}
async function login(data) {
  await api('login',data)
  location.replace('/'+location.search)
}
let timer
async function pair(){
  const data=await api('pair',{})
  $('section').hidden=false
  $('#qr').src=data.qr
  $('output').textContent=data.code.slice(0,4)+' '+data.code.slice(4)
  $('#hint').textContent='手机连上同一个 Tailscale 网络后，用相机扫码。也可以打开 '+data.url+' 手动输入下方数字。请勿分享。'
  const end=Date.now()+data.seconds*1000
  clearInterval(timer)
  function tick(){
    const left=Math.ceil((end-Date.now())/1000)
    $('#expires').textContent=left>0?'仅可使用一次，'+left+' 秒后过期':'已过期，请刷新配对码'
    if (left<=0){
      clearInterval(timer)
      $('#qr').removeAttribute('src')
      $('output').textContent=''
    }
  }
  tick()
  timer=setInterval(tick,1000)
}
$('#refresh').onclick=()=>run(pair)
$('#join').onclick=()=>run(()=>login({mac:true}))
form.onsubmit=e=>{e.preventDefault();run(()=>login({code:$('input').value}))}
run(async()=>{
  const device=await api('device')
  if(device.logged && location.pathname==='/pair'){
    $('#back').hidden=false
    $('#title').textContent='连接手机'
    if (device.mac) await pair()
    else $('#hint').textContent='这台设备已连接。请在已授权的电脑上选择「连接手机」来授权另一台设备。'
  }else if(device.logged){
    location.replace('/'+location.search)
  }else if(device.mac && !handoff){
    $('#title').textContent='和 Hermes 聊天'
    $('#hint').textContent='使用这台已授权电脑的设备身份登录。'
    $('#join').hidden=false
  }else{
    $('#title').textContent='连接 Crisp Desk'
    $('#hint').textContent='在已授权的电脑上打开聊天，点右上角的「···」，选择「连接手机」获取配对码。'
    form.hidden=false
    if(handoff)await login({code:handoff})
  }
})
