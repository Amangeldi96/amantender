import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {run} from './telegram-bot.mjs'

test('sends each new suitable tender once',async t=>{
  delete process.env.OPENAI_API_KEY
  const now=Date.parse('2026-12-16T15:00:00+06:00')
  const item=(n,title,amount,published='16.12.2026 14:59')=>({url:'https://zakupki.gov.kg/'+n,host:'zakupki.gov.kg',number:String(n),title,buyer:'A & <B>',amount,published,deadline:'21.12.2026 10:00',type:'Товары'})
  let items=[item(1,'Старый','900 000')],fail=false
  const sent=[]
  t.mock.method(globalThis,'fetch',async(url,o)=>{
    url=String(url?.url||url)
    if(url.includes('/api/orders'))return Response.json({items})
    if(url.includes('api.telegram.org')){
      if(fail)return Response.json({ok:false,description:'chat not found'},{status:400})
      sent.push(JSON.parse(o.body));return Response.json({ok:true})
    }
    throw Error('offline')
  })
  const options={token:'t',chat:'@c',dir:mkdtempSync(join(tmpdir(),'tg-')),min:400000,max:null,site:'https://s',pause:0,now}
  assert.equal(await run(options),0)
  items=[item(2,'Закуп модемов','9 331 335,62'),item(3,'Бензин АИ-92','900 000'),item(4,'Шатер','30 000'),item(5,'Насос','900 000','01.12.2026 10:00'),...items]
  fail=true
  await assert.rejects(run(options),/chat not found/)
  fail=false
  assert.equal(await run(options),1)
  assert.equal(await run(options),0)
  assert.equal(sent.length,1)
  assert.match(sent[0].text,/№ 2[\s\S]*A &amp; &lt;B&gt;/)
})
