// Sends new tenders to everyone who pressed Start in the bot (and to a channel, if TELEGRAM_CHAT is set).
// Runs on a schedule in GitHub Actions, so it does not depend on the computer that serves WhatsApp.
import {readFileSync,writeFileSync,renameSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {ai} from './ai.mjs'
import {eligible} from './whatsapp.mjs'
import {collect,portals} from './procurement.mjs'

const DAY=86400000
const SETUP=1
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const html=s=>String(s??'').replace(/\s+/g,' ').trim()
const escape=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
const cut=(s,n)=>{const t=html(s);return escape(t.length>n?t.slice(0,n-1)+'…':t)}
const time=s=>{
  const m=/^(\d\d)\.(\d\d)\.(\d{4}) (\d\d:\d\d)/.exec(s||'')
  return m?Date.parse(m[3]+'-'+m[2]+'-'+m[1]+'T'+m[4]+':00+06:00'):NaN
}
export const text=(i,watched)=>['<b>'+(watched?'⭐ ':'')+cut(i.title,900)+'</b>','','🏢 '+cut(i.buyer,400),
  '💰 <b>'+cut(i.amount,60)+' сом</b>','⏰ Мөөнөтү: '+cut(i.deadline,60),'№ '+cut(i.number,60)].join('\n')

const goods=i=>/^(товары|goods|товарлар)$/iu.test(String(i.type).trim())
// The site is quick, but its host may show robots a security page. Then the portals are read directly.
export async function feed(site){
  try{
    const res=await fetch(site+'/api/orders',{signal:AbortSignal.timeout(60000)})
    if(!res.ok)throw Error('Site '+res.status)
    const {items}=await res.json()
    if(!Array.isArray(items)||!items.length)throw Error('Site returned no tenders')
    return {items,from:'site'}
  }catch(e){console.warn('Reading portals directly:',e.message)}
  const found=new Map()
  await Promise.all(portals.map(host=>collect(host,found,90000,true).catch(e=>console.warn(host,e.cause?.code||e.message))))
  const items=[...found.values()].filter(goods)
  if(!items.length)throw Error('No tenders from the site or the portals')
  return {items,from:'portals'}
}

export async function run({token,channel='',dir,min,max,site,pause=1100,limit=40,listenSeconds=0,now=Date.now()}){
  async function api(method,body={}){
    for(let attempt=0;attempt<3;attempt++){
      const res=await fetch('https://api.telegram.org/bot'+token+'/'+method,{method:'POST',signal:AbortSignal.timeout(20000),
        headers:{'content-type':'application/json'},body:JSON.stringify(body)})
      const data=await res.json().catch(()=>({}))
      if(data.ok)return data.result
      if(res.status!==429){
        const e=Error('Telegram '+method+' '+res.status+': '+(data.description||''))
        // Blocked the bot or deleted the account.
        e.gone=res.status===403||/chat not found|user is deactivated/i.test(data.description||'')
        throw e
      }
      await wait(((data.parameters?.retry_after||5)+1)*1000)
    }
    throw Error('Telegram '+method+': too many requests')
  }
  const say=(chat,body,keyboard)=>api('sendMessage',{chat_id:chat,text:body,parse_mode:'HTML',link_preview_options:{is_disabled:true},reply_markup:{inline_keyboard:keyboard}})
  // Buttons that open the Mini App are allowed only in private chats.
  const all={text:'📋 Бардык тендерлер',web_app:{url:site+'/'}}
  const tender=(chat,i,watched)=>say(chat,text(i,watched),[[{text:'Порталда ачуу',url:i.url}],...(chat===channel?[]:[[all]])])

  mkdirSync(dir,{recursive:true})
  const file=join(dir,'sent.json')
  let state=null
  try{state=JSON.parse(readFileSync(file,'utf8'))}catch(e){if(e.code!=='ENOENT')throw e}
  const save=()=>{writeFileSync(file+'.tmp',JSON.stringify(state));renameSync(file+'.tmp',file)}
  state??={after:now,seen:{},initial:true}
  const greetings=new Set()
  state.chats??={};state.partial??={};state.offset??=0
  save()

  const helper=ai(dir)
  helper.update({action:'setRange',value:{min,max}})
  let newest=[]
  async function welcome(chat){
    const from=min?' '+min.toLocaleString('ru-RU')+' сомдон жогорку':''
    await say(chat,'✅ <b>Кош келиңиз!</b>\n\nЭми'+from+' жаңы тендерлер ушул жерге өзү келип турат.\n\nТоктотуу: /stop',[[all]])
    greetings.add(chat)
  }
  async function examples(chat){
    let shown=0
    for(const i of newest.filter(i=>state.seen[i.url]&&eligible(i,{min,max})&&time(i.deadline)>now).slice(0,10)){
      if(shown===3)break
      const verdict=await helper.decide(i)
      if(!verdict.send)continue
      await wait(pause);await tender(chat,i,verdict.watched);shown++
    }
  }
  const until=Date.now()+listenSeconds*1000
  if(listenSeconds){
    const me=await api('getMe')
    console.log('Bot @'+me.username)
  }
  let timeout=0
  for(;;){
    const updates=await api('getUpdates',{offset:state.offset,limit:100,timeout,allowed_updates:['message','my_chat_member']})
    for(const u of updates){
      const ack=()=>{state.offset=u.update_id+1;save()}
      const chat=(u.message||u.my_chat_member)?.chat
      if(chat?.type!=='private'){ack();continue}
      const id=String(chat.id)
      if(u.my_chat_member){
        if(u.my_chat_member.new_chat_member?.status==='kicked'){delete state.chats[id];save()}
        ack();continue
      }
      const command=String(u.message.text||'').trim().split(/[\s@]/)[0].toLowerCase()
      try{
        if(command==='/start'){await welcome(id);state.chats[id]??=now;save();console.log('Telegram /start delivered')}
        else if(command==='/stop'){
          delete state.chats[id];save()
          await say(id,'Билдирүүлөр токтотулду. Кайра баштоо: /start',[[all]])
        }else await say(id,state.chats[id]?'Жаңы тендерлер ушул жерге өзү келет. Баарын көрүү үчүн баскычты басыңыз.':'Жаңы тендерлерди алуу үчүн /start басыңыз.',[[all]])
      }catch(e){
        if(e.gone){delete state.chats[id];save()}
        else throw e
      }
      ack()
    }
    if(updates.length===100)continue
    if(greetings.size||Date.now()>=until)break
    timeout=Math.min(12,Math.ceil((until-Date.now())/1000))
  }

  if(state.setup!==SETUP)try{
    await api('setMyCommands',{commands:[{command:'start',description:'Жаңы тендерлерди алуу'},{command:'stop',description:'Билдирүүлөрдү токтотуу'}]})
    await api('setMyDescription',{description:'Кыргызстандагы жаңы тендерлер түз Telegram\'га келет.\n\nStart басыңыз. Биринчи жооп 5–20 мүнөттүн ичинде келет.'})
    state.setup=SETUP;save()
  }catch{console.warn("Skipping bot description update")}
  const {items,from}=await feed(site)
  if(state.initial){
    state.seen=Object.fromEntries(items.map(i=>[i.url,now]))
    delete state.initial
    save()
  }
  newest=items.slice().sort((a,b)=>time(b.published)-time(a.published))
  for(const id of greetings)if(state.chats[id])await examples(id).catch(()=>console.warn('Example unavailable'))
  let sent=0,failed=0
  for(const i of newest.slice().reverse()){
    if(state.seen[i.url])continue
    const published=time(i.published)
    // Old tenders that reappear in the feed are not news.
    if(!(published>=Math.max(state.after-3600000,now-2*DAY)))continue
    if(sent>=limit)break
    const targets=[...(channel?[channel]:[]),...Object.keys(state.chats)]
    let complete=true
    if(targets.length&&eligible(i,{min,max})){
      const verdict=await helper.decide(i)
      if(verdict.send){
        const done=new Set(state.partial[i.url])
        for(const chat of targets){
          if(done.has(chat))continue
          try{
            await tender(chat,i,verdict.watched)
            done.add(chat);state.partial[i.url]=[...done];save()
          }catch(e){
            console.warn(e.message)
            if(e.gone&&chat!==channel){delete state.chats[chat];save();continue}
            // The next run retries only those who did not receive it.
            complete=false;failed++
          }
          await wait(35)
        }
        sent++
        await wait(channel?Math.max(pause,pause&&3200):pause)
      }
    }
    if(!complete)continue
    state.seen[i.url]=now
    delete state.partial[i.url]
    save()
  }
  const current=new Set(items.map(i=>i.url))
  for(const url in state.seen)if(state.seen[url]<now-35*DAY&&!current.has(url))delete state.seen[url]
  if(from==='site')for(const url in state.partial)if(!current.has(url))delete state.partial[url]
  save()
  console.log('Feed',from,items.length,'subscribers',Object.keys(state.chats).length,'tenders',sent,'failed',failed)
  if(failed)throw Error('Some messages were not delivered and will be retried')
  return sent
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const {TELEGRAM_BOT_TOKEN:token,TELEGRAM_CHAT:channel,MIN_AMOUNT,MAX_AMOUNT,SITE_URL}=process.env
  const site=(SITE_URL||'https://amantender.vercel.app').replace(/\/+$/,'')
  if(!token){
    throw Error('Missing TELEGRAM_BOT_TOKEN')
  }
  const min=Number(MIN_AMOUNT||400000),max=MAX_AMOUNT?Number(MAX_AMOUNT):null
  await run({token:token.trim(),channel:channel?.trim(),dir:'.telegram',min,max,site,listenSeconds:process.env.GITHUB_EVENT_NAME==='push'?100:0})
}
