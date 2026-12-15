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
    const value=action==='groups'?['first','second','third','fourth','fifth'].map(name=>({id:name+'@g.us',name})):true
    c.emit('message',{id,value})
  }
  queueMicrotask(()=>c.emit('message',{status:'ready',sender:'test'}))
  return c
}}})
mock.module('./ai.mjs',{namedExports:{ai:()=>({
  watched:()=>false,range:()=>({min:900000,max:null}),decide:async()=>({send:true}),
  second:{plan:async()=>rule,decide:async i=>i.title==='ноутбук'}
})}})
const {whatsapp,message}=await import('./whatsapp.mjs')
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
 const third={slot:3,group:'third@g.us',min:500000,max:600000,all:true}
 const fourth={...third,slot:4,group:'fourth@g.us',all:false,filters:['ноутбук']}
 const fifth={...third,slot:5,group:'fifth@g.us',min:700000,max:null}
 for(const invalid of [{slot:6},{group:args.group},{group:'first@g.us'},{max:1},{min:-1},{all:false,filters:[]}]){
   assert.equal((await call('saveExtra',{...third,...invalid})).http,400)
 }
 delete process.env.OPENAI_API_KEY
 assert.equal((await call('saveExtra',third)).http,200)
 assert.equal((await call('saveExtra',fourth)).http,400)
 process.env.OPENAI_API_KEY='mock'
 assert.equal((await call('saveExtra',{...third,slot:4})).http,400)
 assert.equal((await call('saveExtra',fourth)).http,200)
 assert.equal((await call('saveExtra',fifth)).http,200)
 assert.equal((await call('planSecond',{...args,group:third.group})).http,400)
 await call('stop')
 assert.equal((await call('enable',{group:fifth.group})).http,400)
 sent.length=0
 const a=item(6,'стол','500 000'),b=item(7,'ноутбук','600 000'),c=item(8,'стол','750 000')
 list.push(a,b,c,item(9,'стол','600 001'),{...a,url:'service',type:'Услуги'})
 await notify();await notify();await wait(2200)
 const messages=id=>sent.filter(([to])=>to===id).map(([,body])=>body)
 assert.deepEqual(messages(third.group),[message(b,false),message(a,false)])
 assert.deepEqual(messages(fourth.group),[message(b,false)])
 assert.deepEqual(messages(fifth.group),[message(c,false)])
 assert.equal((await call('stopExtra',third)).additional[3].enabled,false)
 const restart=whatsapp(server,()=>list)
 server.httpServer.emit('listening')
 const {additional}=await call('status')
 assert.equal(additional[3].enabled,false)
 assert.deepEqual(additional[4].rule.filters,['ноутбук'])
 await restart();await wait(100)
 assert.equal(sent.length,4)
})


