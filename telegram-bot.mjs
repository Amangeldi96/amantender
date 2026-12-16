// Sends new tenders to a Telegram channel or group. Runs on a schedule in GitHub Actions, no computer needed.
import {readFileSync,writeFileSync,renameSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {ai} from './ai.mjs'
import {eligible} from './whatsapp.mjs'

const DAY=86400000
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const html=s=>String(s??'').replace(/\s+/g,' ').trim().replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
const time=s=>{
  const m=/^(\d\d)\.(\d\d)\.(\d{4}) (\d\d:\d\d)/.exec(s||'')
  return m?Date.parse(m[3]+'-'+m[2]+'-'+m[1]+'T'+m[4]+':00+06:00'):NaN
}
export const text=(i,watched)=>[
  '<b>'+(watched?'⭐ ':'')+'№ '+html(i.number)+'</b>',html(i.buyer).slice(0,600),'<b>'+html(i.title).slice(0,1500)+'</b>',
  '💰 '+html(i.amount)+' сом','⏰ Мөөнөтү: '+html(i.deadline)].join('\n')

export async function run({token,chat,dir,min,max,site,pause=3200,limit=40,now=Date.now()}){
  async function send(item,watched){
    for(let attempt=0;attempt<3;attempt++){
      const res=await fetch('https://api.telegram.org/bot'+token+'/sendMessage',{method:'POST',signal:AbortSignal.timeout(20000),
        headers:{'content-type':'application/json'},
        body:JSON.stringify({chat_id:chat,text:text(item,watched),parse_mode:'HTML',link_preview_options:{is_disabled:true},
          reply_markup:{inline_keyboard:[[{text:'Порталда ачуу',url:item.url}]]}})})
      const data=await res.json().catch(()=>({}))
      if(data.ok)return
      if(res.status!==429)throw Error('Telegram '+res.status+': '+(data.description||''))
      await wait(((data.parameters?.retry_after||5)+1)*1000)
    }
    throw Error('Telegram: too many requests')
  }
  mkdirSync(dir,{recursive:true})
  const file=join(dir,'sent.json')
  let state=null
  try{state=JSON.parse(readFileSync(file,'utf8'))}catch(e){if(e.code!=='ENOENT')throw e}
  // A new destination starts clean instead of receiving the old list.
  if(state&&state.chat!==chat)state=null
  const save=()=>{writeFileSync(file+'.tmp',JSON.stringify(state));renameSync(file+'.tmp',file)}
  const res=await fetch(site+'/api/orders',{signal:AbortSignal.timeout(60000)})
  if(!res.ok)throw Error('Site '+res.status)
  const {items}=await res.json()
  if(!Array.isArray(items)||!items.length)throw Error('Site returned no tenders')
  if(!state){
    state={chat,after:now,seen:Object.fromEntries(items.map(i=>[i.url,now]))}
    save()
    console.log('First run: remembered',items.length,'old tenders, nothing sent')
    return 0
  }
  const helper=ai(dir)
  helper.update({action:'setRange',value:{min,max}})
  let sent=0
  for(const i of items.slice().sort((a,b)=>time(a.published)-time(b.published))){
    if(state.seen[i.url])continue
    const published=time(i.published)
    // Old tenders that reappear in the feed are not news.
    if(!(published>=Math.max(state.after-3600000,now-2*DAY)))continue
    if(sent>=limit)break
    if(eligible(i,{min,max})){
      const verdict=await helper.decide(i)
      if(verdict.send){await send(i,verdict.watched);sent++;await wait(pause)}
    }
    state.seen[i.url]=now
    save()
  }
  for(const url in state.seen)if(state.seen[url]<now-35*DAY&&!items.some(i=>i.url===url))delete state.seen[url]
  save()
  console.log('Sent',sent)
  return sent
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const {TELEGRAM_BOT_TOKEN:token,TELEGRAM_CHAT:chat,MIN_AMOUNT,MAX_AMOUNT,SITE_URL}=process.env
  if(!token||!chat){console.log('TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT is not set yet');process.exit(0)}
  const min=Number(MIN_AMOUNT||400000),max=MAX_AMOUNT?Number(MAX_AMOUNT):null
  await run({token,chat,dir:'.telegram',min,max,site:SITE_URL||'https://amantender.vercel.app'})
}
