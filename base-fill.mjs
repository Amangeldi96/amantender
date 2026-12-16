import {existsSync} from 'node:fs'
import {resolve} from 'node:path'
const site='https://tenderkg.vercel.app'
let browser,busy=false
export function fill(values){
  const fields={number:/тендер номер/i,org:/организация/i,person:/ким аткарды|аткаруучу/i,company:/кайсы компания/i,name:/товардын аталышы|лот №/i,sum:/суммасы/i,date:/срок вскрытия/i,gopp:/гопп/i,goik:/гоик/i}
  const inputs=[...document.querySelectorAll('input,textarea')].filter(el=>el.offsetWidth&&['text','number','date','search','textarea','tel'].includes(el.type))
  const controls={}
  for(const el of inputs){
    let box=el.parentElement
    while(box&&box.querySelectorAll('input:not([type=hidden]),textarea').length===1){
      const text=el.labels?.[0]?.innerText||box.innerText
      const key=Object.keys(fields).find(k=>fields[k].test(text))
      if(key){controls[key]=el;break}
      box=box.parentElement
    }
  }
  for(const [key,el] of Object.entries(controls)){
    if(!values[key]||el.value===values[key])continue
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,values[key])
    el.dispatchEvent(new Event('input',{bubbles:true}))
    el.dispatchEvent(new Event('change',{bubbles:true}))
  }
  return Object.keys(fields).every(k=>!values[k]||controls[k]?.value===values[k])
}
export async function baseFill(req,res){
  const end=code=>{res.statusCode=code;res.end()}
  if(req.method!=='POST'||req.headers['x-tender']!=='1'||!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)||!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(req.headers.origin)||req.headers.origin!=='http://'+req.headers.host)return end(403)
  if(busy)return end(409)
  busy=true
  try{
    let body=''
    for await(const chunk of req.setEncoding('utf8')){body+=chunk;if(body.length>10000)return end(413)}
    const data=JSON.parse(body)
    if(!/^\d{12,16}$/.test(data.number)||Object.values(data).some(v=>typeof v!=='string'))return end(400)
    if(!browser?.connected){
      const {default:puppeteer}=await import('puppeteer')
      const executablePath=['C:/Program Files/Google/Chrome/Application/chrome.exe','C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium'].find(existsSync)
      browser=await puppeteer.launch({headless:false,executablePath,userDataDir:resolve('.feed/tenderflow'),defaultViewport:null})
    }
    const page=await browser.newPage()
    await page.goto(site,{waitUntil:'domcontentloaded'})
    await page.bringToFront()
    await page.waitForFunction(()=>{
      if(location.origin!=='https://tenderkg.vercel.app')return false
      const button=[...document.querySelectorAll('button,a')].find(b=>b.offsetWidth&&/тендер кошуу/i.test(b.innerText))
      if(button){button.click();return true}
    },{timeout:150000,polling:500})
    await page.waitForSelector('input[type=date]',{visible:true,timeout:10000})
    if(new URL(page.url()).origin!==site)return end(403)
    await page.evaluate(fill,data)
    await new Promise(r=>setTimeout(r,450))
    end(await page.evaluate(fill,data)?204:422)
  }catch{end(502)}finally{busy=false}
}