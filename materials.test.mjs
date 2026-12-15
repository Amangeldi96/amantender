import {test} from 'node:test'
import assert from 'node:assert/strict'
import {secondAI,groupMessage} from './second-group.mjs'
import {eligible} from './whatsapp.mjs'
test('strict construction materials only',async()=>{
 const rule={materialsOnly:true,min:600000.01,max:null,fields:['number']}
 const match=async(title,lots=[],ok=true)=>secondAI(async()=>({onlyMaterials:ok,matches:true}),null,async()=>lots).decide({title,buyer:'Завод цемента'},rule)
 for(const title of ['Силовые масленые трансформаторы типа ТМГ','Цемент и телефоны','Канцелярия','Строительные работы','Покупка строительных материалов и инвентаря','Бетономешалка','Товары'])assert.equal(await match(title),false,title)
 assert.equal(await match('Строительные материалы',['Цемент','Трансформаторы']),false)
 assert.equal(await match('Курулуш материалдарын сатып алуу'),true)
 assert.equal(await match('Цемент, песок, отсев, щебень'),true)
 assert.equal(await match('Цемент',[],false),false)
 assert.equal(eligible({type:'Товары',amount:'600 000'},rule),false)
 assert.equal(eligible({type:'Товары',amount:'600 000,01'},rule),true)
 assert.equal(groupMessage({number:'123'},rule),'123')
})
