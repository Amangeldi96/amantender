import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {run,feed} from './telegram-bot.mjs'

test('subscribers receive each new suitable tender once',async t=>{
  delete process.env.OPENAI_API_KEY
  const now=Date.parse('2026-12-16T15:00:00+06:00')
  const item=(n,title,amount,published='16.12.2026 14:59')=>({url:'https://zakupki.gov.kg/'+n,host:'zakupki.gov.kg',number:String(n),title,buyer:'A & <B>',amount,published,deadline:'21.12.2026 10:00',type:'Товары'})
  const message=(update_id,id,text)=>({update_id,message:{chat:{id,type:'private'},text}})
  let items=[item(1,'Старый насос','900 000')],queue=[message(1,10,'/start'),message(2,20,'/start')],broken=null,blocked=null
  let sent=[]
  t.mock.method(globalThis,'fetch',async(url,o)=>{
    url=String(url?.url||url)
    if(url.includes('/api/orders')){if(queue[0]?.update_id===1&&sent.length===0&&items.length===1)throw Error('Expected greeting before feed');return Response.json({items})}
    if(!url.includes('api.telegram.org'))throw Error('offline')
    const body=JSON.parse(o.body)
    if(url.endsWith('/getUpdates'))return Response.json({ok:true,result:queue.filter(u=>u.update_id>=body.offset)})
    if(url.endsWith('/sendMessage')){
      if(body.chat_id===blocked)return Response.json({ok:false,description:'Forbidden: bot was blocked by the user'},{status:403})
      if(body.chat_id===broken)return Response.json({ok:false,description:'Internal'},{status:500})
      sent.push([body.chat_id,body.text])
    }
    return Response.json({ok:true,result:true})
  })
  const take=()=>{const s=sent;sent=[];return s}
  const options={token:'t',dir:mkdtempSync(join(tmpdir(),'tg-')),min:400000,max:null,site:'https://s',pause:0,now}
  await run(options)
  let got=take()
  // A greeting and one open example for each person.
  assert.deepEqual(got.map(m=>m[0]),['10','20','10','20'])
  assert.match(got[2][1],/Старый насос[\s\S]*A &amp; &lt;B&gt;/)

  items=[item(2,'Закуп модемов','9 331 335,62'),item(3,'Бензин АИ-92','900 000'),item(4,'Шатер','30 000'),item(5,'Насос','900 000','01.12.2026 10:00'),...items]
  broken='20'
  await assert.rejects(run(options),/retried/)
  assert.deepEqual(take().map(m=>m[0]),['10'])
  broken=null
  await run(options)
  got=take()
  assert.equal(got.length,1);assert.equal(got[0][0],'20');assert.match(got[0][1],/модемов/)
  await run(options);assert.equal(take().length,0)

  queue=[message(3,10,'/stop')];blocked='20'
  items=[item(6,'Компьютеры','800 000'),...items]
  await run(options)
  got=take();assert.equal(got.length,1);assert.match(got[0][1],/токтотулду/)
  blocked=null;queue=[]
  items=[item(7,'Телевизоры','800 000'),...items]
  await run(options);assert.equal(take().length,0)
})

test('reads the portals when the site answers with a security page',async t=>{
  const asked=[]
  t.mock.method(globalThis,'fetch',async url=>{
    asked.push(String(url))
    return new Response('<html>Checkpoint</html>',{status:403})
  })
  await assert.rejects(feed('https://s'),/No tenders/)
  assert.ok(asked.some(u=>u.startsWith('https://zakupki.gov.kg/'))&&asked.some(u=>u.startsWith('https://zakupki.okmot.kg/')))
})
