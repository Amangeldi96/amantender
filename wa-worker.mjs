import {groupOptions} from './groups.mjs'
import {createRequire} from 'node:module'
import {existsSync} from 'node:fs'
import {join} from 'node:path'
const require=createRequire(import.meta.url)
const {Client,MessageMedia}=require('whatsapp-web.js')
const QR=require('qrcode')
const chrome=['/usr/bin/chromium','C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync)
// Chrome owns the profile. Never recursively remove a running browser's session on LOGOUT.
const client=new Client({userAgent:false,authTimeoutMs:60000,webVersionCache:{type:'none'},puppeteer:{
  headless:true,args:['--disable-quic','--disable-dev-shm-usage','--disk-cache-size=16777216'],executablePath:chrome,userDataDir:join(process.argv[2],'browser-v2')
}})
let stopping=false,version=0,phoneMode=false,expiry
function clearPair(){
  phoneMode=false
  clearTimeout(expiry)
  version++
}
async function returnToQR(){
  clearPair()
  post({status:'starting'})
  try{await client.cancelPairingCode()}catch{await close()}
}
client.on('code',code=>{
  if(!phoneMode||!code)return
  post({status:'code',code})
  clearTimeout(expiry)
  expiry=setTimeout(returnToQR,150000)
})
function post(payload){if(process.connected&&!stopping)process.send(payload)}
async function close(){
  if(stopping)return
  stopping=true
  setTimeout(()=>process.exit(1),6000).unref()
  await client.destroy().catch(()=>{})
  process.exit(0)
}
client.on('qr',async code=>{
  if(phoneMode)return
  const n=++version
  const qr=await QR.toDataURL(code,{width:290,margin:4})
  if(n===version)post({status:'qr',qr})
})
client.on('authenticated',()=>{clearPair();post({status:'starting'})})
client.on('ready',()=>{clearPair();post({status:'ready',sender:client.info.wid._serialized})})
client.on('auth_failure',()=>{post({status:'failed'});void close()})
client.on('disconnected',reason=>{
  version++
  if(reason==='LOGOUT'){
    // The client re-injects WhatsApp Web in the same page to display a fresh QR.
    post({status:'pairing'})
  }else void close()
})
process.on('disconnect',close)
process.on('message',async({id,action,args})=>{
  try{
    let value
    if(action==='pair'){
      phoneMode=true
      version++
      try{
        await client.requestPairingCode(args[0],true)
        value=true
      }catch(e){await returnToQR();throw e}
    }
    else if(action==='cancelPair'){await returnToQR();value=true}
    else if(action==='groups')value=groupOptions(await client.getChats())
    else if(action==='lookup')value=(await client.getNumberId(args[0]))?._serialized
    else if(action==='send'){await client.sendMessage(...args);value=true}
    else if(action==='sendFile'){
      const [to,file]=args
      await client.sendMessage(to,new MessageMedia(file.type,file.data,file.name),{sendMediaAsDocument:true,sendSeen:false})
      value=true
    }
    else if(action==='logout'){await client.logout();value=true}
    else throw Error()
    post({id,value})
    if(action==='logout')void close()
  }catch{post({id,failed:true})}
})
client.initialize().then(()=>client.pupBrowser?.once('disconnected',close)).catch(e=>{
  console.warn('WA initialization failed',e?.name||'timeout')
  void close()
})






