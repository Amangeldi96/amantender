import {test,mock} from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {mkdtempSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {setTimeout as wait} from 'node:timers/promises'
const rule={min:500000,max:800000,fields:['title','amount'],criteria:'ноутбук',language:'ky',files:false}
const sent=[]
mock.module('node:child_process',{namedExports:{fork(){
  const c=new EventEmitter()
  c.connected=true
  c.send=({id,action,args})=>{
    if(action==='send')sent.push(args.slice(0,2))
    const value=action==='groups'?['first','second'].map(name=>({id:name+'@g.us',name})):true
    c.emit('message',{id,value})
  }
  queueMicrotask(()=>c.emit('message',{status:'ready',sender:'test'}))
  return c
}}})
mock.module('./ai.mjs',{namedExports:{ai:()=>({
  watched:()=>false,range:()=>({min:900000,max:null}),decide:async()=>({send:true}),
  second:{plan:async()=>rule,decide:async i=>i.title==='ноутбук'}
})}})
const {whatsapp}=await import('./whatsapp.mjs')
test('independent groups and duplicate prevention',async()=>{
 process.env.DATA_DIR=mkdtempSync(join(tmpdir(),'aman-test-'))
 process.env.OPENAI_API_KEY='mock'
 const routes={}
 const server={httpServer:new EventEmitter(),cloudOrigin:'https://example.test',middlewares:{use:(p,h)=>routes[p]=h}}
 const item=(n,title,amount)=>({url:'item'+n,number:String(n),title,amount,type:'Товары',published:new Date().toLocaleString('ru-RU',{timeZone:'Asia/Bishkek'}).replace(',','').slice(0,16)})
 const list=[item(1,'ноутбук','600 000')]
 const notify=whatsapp(server,()=>list)
 server.httpServer.emit('listening')
 async function call(action,params={}){
  const req={method:'POST',headers:{origin:server.cloudOrigin,'x-tender':'1'},async *[Symbol.asyncIterator](){yield JSON.stringify({action,...params})}}
  let data
  const res={setHeader(){},end(s){data=JSON.parse(s)}}
  await routes['/api/wa'](req,res)
  return {...data,http:res.statusCode||200}
 }
 await call('connect')
 assert.equal((await call('enable',{group:'first@g.us'})).enabled,true)
 assert.equal((await call('planSecond',{group:'first@g.us'})).http,400)
 const args={group:'second@g.us',instruction:'ноутбук'}
 const {revision}=await call('planSecond',args)
 assert.equal((await call('enableSecond',{...args,revision:'wrong'})).http,400)
 assert.equal((await call('enableSecond',{...args,revision})).second.enabled,true)
 list.push(item(2,'ноутбук','500 000'),item(3,'ноутбук','499 999'),item(4,'стол','600 000'),item(5,'стол','950 000'))
 await notify();await wait(100);await notify()
 assert.equal(sent.length,2)
 assert.equal(sent.find(([id])=>id==='second@g.us')[1],'Аталышы: ноутбук\nСумма: 500 000 сом')
 assert.equal((await call('stopSecond')).enabled,true)
 assert.equal((await call('status')).second.enabled,false)
})


