import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {collect,date,portals} from '../procurement.mjs'

const seed=JSON.parse(readFileSync(join(process.cwd(),'public/orders.json'),'utf8'))
const items=new Map(seed.items.map(i=>[i.url,i]))
const sources=seed.sources
let pending,last=0
async function update(){
  await Promise.all(portals.map(async host=>{
    try{
      await collect(host,items,22000,true)
      sources[host]={updated:Date.now()}
    }catch(e){
      sources[host]={...sources[host],error:true}
      console.warn(host,e.cause?.code||e.message)
    }
  }))
  last=Date.now()
}
export default async function handler(req,res){
  if(Date.now()-last>55000)pending??=update().finally(()=>{pending=null})
  await pending
  const goods=[]
  for(const [key,item] of items){
    if(date(item.published)<Date.now()-30*86400000)items.delete(key)
    else if(/^(товары|goods|товарлар)$/iu.test(item.type.trim()))goods.push(item)
  }
  goods.sort((a,b)=>date(b.published)-date(a.published))
  res.setHeader('Cache-Control','public, max-age=0, s-maxage=60, stale-while-revalidate=120')
  res.json({items:goods,sources,busy:false})
}

