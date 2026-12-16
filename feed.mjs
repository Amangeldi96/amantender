import {resolveOrder} from './resolve-order.mjs'
import {whatsapp} from './whatsapp.mjs'
import {lotDetails,sendLotFile} from './lots.mjs'
import {collect,date,portals} from './procurement.mjs'
import {details} from './details.mjs'
import {readFileSync,writeFileSync,renameSync,mkdirSync} from 'node:fs'


const dir=process.env.DATA_DIR?process.env.DATA_DIR+'/feed':'.feed'
mkdirSync(dir,{recursive:true})
const file=dir+'/regions-v1.json'
let state={items:[],sources:{}}
try {state=JSON.parse(readFileSync(file,'utf8'))} catch(e){if(e.code!=='ENOENT') throw e}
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
    const number=params.get('number'),host=params.get('host')
    const known=state.items.find(i=>i.number===number&&(!host||i.host===host))
    const order=known||resolveOrder({number,host})
    try{
      if(!order)throw Error()
      if(!known&&!(await details(order)).blocks.some(b=>b.value===number))throw Error()
      await sendLotFile(order,params.get('lot'),params.get('file'),res)
    }catch{
      if(!res.headersSent){res.statusCode=502;res.end('File unavailable')}
      else res.destroy()
    }
  })
  server.middlewares.use('/api/detail',async(req,res)=>{
    const params=new URLSearchParams(req.url.split('?')[1])
    const number=params.get('number')
    const host=params.get('host')
    const known=state.items.find(i=>i.number===number&&(!host||host===i.host))
    const order=known||resolveOrder({number,host})
    res.setHeader('Content-Type','application/json; charset=utf-8')
    if(!order){res.statusCode=404;return res.end('{}')}
    const lot=params.get('lot')
    try{
      const data=await details(order)
      if(!known&&!data.blocks.some(b=>b.value===number)){res.statusCode=404;return res.end('{}')}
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









