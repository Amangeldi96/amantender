import {whatsapp} from './whatsapp.mjs'
import {lotDetails,sendLotFile} from './lots.mjs'
import {regionalSearch} from './regions.mjs'
import {details} from './details.mjs'
import {readFileSync,writeFileSync,renameSync,mkdirSync} from 'node:fs'
import {setTimeout as pause} from 'node:timers/promises'

const dir='.feed'
mkdirSync(dir,{recursive:true})
const file=dir+'/regions-v1.json'
let state={items:[],sources:{}}
try {state=JSON.parse(readFileSync(file,'utf8'))} catch(e){if(e.code!=='ENOENT') throw e}
const portals=['zakupki.gov.kg','zakupki.okmot.kg']
export function date(s){
  const m=s?.match(/^(\d\d)\.(\d\d)\.(\d{4}) (\d\d:\d\d)/)
  return m ? Date.parse(m[3]+'-'+m[2]+'-'+m[1]+'T'+m[4]+':00+06:00') : NaN
}
function clean(s){
  return s.replace(/<span[^>]*>.*?<\/span>/s,'').replace(/<[^>]+>/g,' ')
    .replace(/&nbsp;|&#160;/g,' ').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&').replace(/\s+/g,' ').trim()
}
export function parse(html,host){
  const rows=[]
  for(const [,id,row] of html.matchAll(/<tr data-ri="\d+" data-rk="(\d+)"[^>]*>(.*?)<\/tr>/gs)){
    const [number,buyer,type,title,,,amount,published,deadline]=Array.from(row.matchAll(/<td[^>]*>(.*?)<\/td>/gs),m=>clean(m[1]))
    if(!title || !number || !date(published) || !date(deadline)) throw Error('Unexpected order format')
    rows.push({host,number,buyer,type,title,amount,published,deadline,url:'https://'+host+'/popp/view/order/view.xhtml?id='+id})
  }
  if(!rows.length) throw Error('No rows')
  return rows
}
async function collect(host,items){
  const base='https://'+host+'/popp/view/order/list.xhtml'
  const signal=AbortSignal.timeout(110000)
  const res=await fetch(base,{signal,redirect:'error'})
  if(!res.ok) throw Error(String(res.status))
  let html=await res.text()
  const cookie=res.headers.getSetCookie().map(s=>s.split(';')[0]).join('; ')
  html=await regionalSearch(html,base,cookie,signal)
  const table=html.match(/DataTable","[^"]+",\{id:"([^"]+)",paginator/)?.[1]
  const form=table?.split(':')[0]
  let view=html.match(/name="javax.faces.ViewState"[^>]*value="([^"]+)"/)?.[1]
  const known=new Set([...items.values()].filter(i=>i.host===host).map(i=>i.url))
  const today=new Date(Date.now()+21600000).toISOString().slice(0,10).split('-').reverse().join('.')
  let previous
  for(let page=0;page<80;page++){
    const rows=parse(html,host)
    if(previous===rows[0].url) throw Error('Repeated page')
    previous=rows[0].url
    for(const row of rows) items.set(row.url,row)
    if(rows.length<10 || rows.every(r=>known.has(r.url)) || (!known.size && rows.at(-1).published.slice(0,10)!==today)) return
    if(!table||!view) throw Error('Missing paginator')
    await pause(650)
    const body=new URLSearchParams({'javax.faces.partial.ajax':'true','javax.faces.source':table,
      'javax.faces.partial.execute':table,'javax.faces.partial.render':table,
      [table]:table,[table+'_pagination']:'true',[table+'_first']:String((page+1)*10),
      [table+'_rows']:'10',[table+'_encodeFeature']:'true',[form]:form,'javax.faces.ViewState':view})
    const next=await fetch(base+'?cid=1',{method:'POST',signal,redirect:'error',body,headers:{cookie,'Faces-Request':'partial/ajax'}})
    if(!next.ok) throw Error(String(next.status))
    html=await next.text()
    view=html.match(/<update id="[^"]*javax.faces.ViewState[^"]*"><!\[CDATA\[([^\]]+)/)?.[1]||view
  }
  throw Error('Page limit')
}
export async function refresh(){
  const items=new Map(state.items.map(i=>[i.url,i]))
  const sources={...state.sources}
  await Promise.all(portals.map(async host=>{
    try{await collect(host,items);sources[host]={updated:Date.now()}}
    catch(e){console.warn(host,e.message,e.cause?.code);sources[host]={...sources[host],error:true}}
  }))
  state={sources,items:[...items.values()].filter(i=>date(i.published)>Date.now()-30*86400000).sort((a,b)=>date(b.published)-date(a.published))}
  writeFileSync(file+'.tmp',JSON.stringify(state))
  renameSync(file+'.tmp',file)
  console.log(new Date(),sources,state.items.length)
}
export function start(server){
  const notify=whatsapp(server,()=>state.items)
  let busy=false
  async function run(){
    if(busy)return
    busy=true
    try{await refresh();void notify()}catch(e){console.error(e.message)}finally{busy=false}
  }
  run()
  const timer=setInterval(run,60000)
  server.httpServer?.once('close',()=>clearInterval(timer))
  server.middlewares.use('/api/lot-file',async(req,res)=>{
    const params=new URLSearchParams(req.url.split('?')[1])
    const order=state.items.find(i=>i.number===params.get('number'))
    try{
      if(!order)throw Error()
      await sendLotFile(order,params.get('lot'),params.get('file'),res)
    }catch{
      if(!res.headersSent){res.statusCode=502;res.end('File unavailable')}
      else res.destroy()
    }
  })
  server.middlewares.use('/api/detail',async(req,res)=>{
    const number=new URLSearchParams(req.url.split('?')[1]).get('number')
    const order=state.items.find(i=>i.number===number)
    res.setHeader('Content-Type','application/json; charset=utf-8')
    if(!order){res.statusCode=404;return res.end('{}')}
    const lot=new URLSearchParams(req.url.split('?')[1]).get('lot')
    try{
      const data=await details(order)
      if(lot!==null&&!data.blocks.some(b=>b.lot===lot)){res.statusCode=404;return res.end('{}')}
      res.end(JSON.stringify(lot===null?data:await lotDetails(order,lot)))
    }
    catch{res.statusCode=502;res.end('{}')}
  })
  server.middlewares.use('/api/orders',(req,res)=>{
    res.setHeader('Content-Type','application/json; charset=utf-8')
    res.setHeader('Cache-Control','no-store')
    // Keep the full regional history for pagination, expose only goods to search and notifications.
    const items=state.items.filter(({type})=>/^(товары|goods|товарлар)$/iu.test(type.trim()))
    res.end(JSON.stringify({...state,items,busy}))
  })
}







