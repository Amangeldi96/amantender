import {test} from 'node:test'
import assert from 'node:assert/strict'
import {market,photo,productLink} from './market.mjs'

test('Keep exact KG results and search abroad only for missing products',async t=>{
  const saved=process.env.OPENAI_API_KEY
  process.env.OPENAI_API_KEY='mock'
  t.after(()=>{if(saved===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=saved})
  const batches=[]
  t.mock.method(globalThis,'fetch',async (_,opts)=>{
    const items=JSON.parse(JSON.parse(opts.body).input[1].content)
    batches.push(items.map(x=>x.index))
    const index=batches.length===1?0:1
    const url='https://shop.invalid/'+index
    const offers=[{index,url,country:index?'Казакстан':'Бишкек',currency:index?'KZT':'KGS',price:50,title:'Product',unit:'kg',exact:true}]
    if(!index)offers.push({...offers[0],index:1,url:'https://unverified.invalid/item'})
    return {ok:true,json:async()=>({output:[{action:{sources:[{url}]}},{content:[{type:'output_text',text:JSON.stringify({offers})}]}]})}
  })
  const {offers}=await market([{name:'a'},{name:'b'}],()=>{},{open:async (u,img)=>img?'data:image/png;base64,AA':{html:'<meta property="og:image" content="/p.png">',url:u}})
  assert.deepEqual(batches,[[0,1],[1],[1]])
  assert.deepEqual(offers.map(x=>x.local),[true,false])
  assert.equal(offers[1].currency,'KZT')
})
test('Extract the product photo from the merchant page',()=>{
  assert.equal(photo('<meta property="og:image" content="/photo.jpg">','https://shop.invalid/item'),'https://shop.invalid/photo.jpg')
})
test('Accept only product pages as links',()=>{
  assert.equal(productLink('https://betur.kg/'),'')
  assert.equal(productLink('https://shop.kg/ru'),'')
  assert.equal(productLink('https://shop.kg/search?q=pipe'),'')
  assert.equal(productLink('https://mtt.kg/product/truba-40x40'),'https://mtt.kg/product/truba-40x40')
})
test('Skip a product whose page does not open and use the next one',async t=>{
  const saved=process.env.OPENAI_API_KEY
  process.env.OPENAI_API_KEY='mock'
  t.after(()=>{if(saved===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=saved})
  t.mock.method(globalThis,'fetch',async ()=>{
    const offers=[{index:0,url:'https://dead.invalid/p/1',country:'Кыргызстан',currency:'KGS',price:10,title:'A',unit:'m',exact:true,note:''},
      {index:0,url:'https://live.invalid/p/2',country:'Кыргызстан',currency:'KGS',price:12,title:'A',unit:'m',exact:true,note:''}]
    return {ok:true,json:async()=>({output:[{action:{sources:offers.map(o=>({url:o.url}))}},{content:[{type:'output_text',text:JSON.stringify({offers})}]}]})}
  })
  const {offers}=await market([{name:'z'}],()=>{},{open:async u=>{if(u.includes('dead'))throw Error();return {html:'',url:u}}})
  assert.equal(offers[0].url,'https://live.invalid/p/2')
})
