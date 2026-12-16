import {test} from 'node:test'
import assert from 'node:assert/strict'
import {estimatePrices,combine} from './src/estimate.mjs'
import {parseRates} from './technical.mjs'
const one={name:'Запчасти',unit:'Условная единица',spec:'согласно приложения',qty:1}
test('Replace the placeholder with parts, without counting it again',()=>{
  const parts=combine([one],[{name:'Втулка 111',unit:'шт',qty:6},{name:'Ковш',unit:'шт',qty:1}],'ЭКГ')
  assert.equal(parts.length,2)
  assert.equal(parts.reduce((sum,r)=>sum+r.qty,0),7)
})
test('Computer components without quantities describe a set, not new units',()=>{
  const [row]=combine([{...one,qty:2,unit:'Штука'}],[{name:'Монитор',qty:null,spec:'24'},{name:'Память',qty:null,spec:'16GB'}],'Компьютер')
  assert.equal(row.qty,2)
  assert.match(row.spec,/Монитор.*16GB/)
})
test('Conflicting quantity does not allow an automatic estimate',()=>{
  const rows=combine([{...one,name:'Ковш',unit:'шт',qty:2,spec:'steel'}],[{name:'Ковш',qty:5}],'')
  assert.equal(estimatePrices(rows,[{exact:true,price:90,currency:'KGS'}],{},{}).count,0)
})
test('Convert nominal rates, respect overrides and exclude absent rates and mismatches',()=>{
  const rates=parseRates('<CurrencyRates Date="16.12.2026"><Currency ISOCode="KZT"><Nominal>100</Nominal><Value>18,68</Value></Currency></CurrencyRates>')
  const rows=Array(5).fill({qty:2,unit:'шт'})
  const offer={price:100,exact:true,currency:'KZT'}
  const offers=[offer,{...offer,currency:'KGS'},{...offer,exact:false},{...offer,currency:'USD'},offer]
  const result=estimatePrices(rows,offers,{4:'75'},rates)
  assert.deepEqual(result.costs,[37.36,200,null,null,150])
  assert.equal(result.count,3)
  assert.equal(result.sum,387.36)
})
