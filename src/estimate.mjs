export function numeric(raw){
  const text=String(raw??'').replace(/\s/g,'').replace(/,(?=\d{3}(?:,|\.))/g,'').replace(',','.')
  return /^\d+(\.\d+)?$/.test(text)&&Number.isFinite(+text)?+text:null
}
export function materials(rows,lot){
  return rows.flatMap(fields=>{
    const get=re=>fields.find(([name])=>re.test(name))?.[1]||''
    const unit=get(/единица измерения|өлчөм бирдиги|unit of measure/i)
    const qty=get(/количество|саны|quantity/i)
    const spec=get(/техническая спецификация|техникалык|technical spec/i)
    const name=get(/ОКГЗ|наименование товара|product name|CPV/i)
    if(!qty&&!unit&&!name&&!spec)return []
    return [{lot,name,spec,unit,qty:numeric(qty),price:numeric(get(/цена за единицу|unit price|бирдик баасы/i))}]
  })
}
export function totals(rows,prices){
  let sum=0,count=0
  const units=new Map()
  const costs=rows.map((r,i)=>{
    if(r.qty==null)return null
    if(r.unit)units.set(r.unit,(units.get(r.unit)||0)+r.qty)
    const price=numeric(prices[i]??r.price)
    if(price==null)return null
    const cost=Math.round(price*r.qty*100)
    count++
    sum+=cost
    return cost/100
  })
  return {units,costs,count,sum:sum/100}
}

export const generic=r=>/условная единица|шарттуу бирдик|conventional unit/i.test(r.unit)||/согласно (прил|прикреп|тех|спец|ведом)|в приложении|см\.?\s*(прил|файл|тз)|тиркеме|по тз|согласно тз/i.test(r.spec)
export function combine(lines,parts,context){
  const clean=s=>String(s||'').toLowerCase().replace(/[^\p{L}\d]/gu,'')
  const key=r=>clean(r.name.replace(/^\d{8}-\d\s*:\s*/, ''))
  const prepared=parts.map(r=>({...r,context,unit:r.unit||(/^(ковш|втулка)\s/i.test(r.name)?'даана':'')}))
  if(!lines.length)return prepared
  if(!prepared.length)return lines.map(r=>({...r,context,unresolved:generic(r)}))
  if(lines.length===1&&prepared.length>1&&prepared.every(p=>p.qty==null)&&lines[0].qty!=null){
    const spec=prepared.map(p=>p.name+' '+p.spec).join('; ')
    return [{...lines[0],context,source:prepared[0].source,spec}]
  }
  if(lines.length===1&&generic(lines[0])&&prepared.every(p=>p.qty!=null)&&
     (lines[0].qty===1||lines[0].qty==null||/условная единица|шарттуу бирдик/i.test(lines[0].unit)))return prepared.map(p=>({...p,unit:p.unit||(prepared.length===1?lines[0].unit:'')}))
  return lines.map(r=>{
    const match=prepared.filter(p=>key(p)&&(key(r)===key(p)||clean(r.spec).includes(key(p))))
    const p=match.length===1?match[0]:lines.length===1&&prepared.length===1?prepared[0]:null
    if(!p)return {...r,context,unresolved:generic(r)}
    const conflict=r.qty!=null&&p.qty!=null&&r.qty!==p.qty
    return {...r,context,source:p.source,name:p.name,qty:r.qty??p.qty,unit:r.unit||p.unit,
      spec:[p.spec,r.spec].filter(Boolean).join(' · '),unresolved:conflict,conflict}
  })
}

const UNITS=[[/^(м|метр|метр[аов]*|погонный метр|п\.?\s*м|m|meter|metre)$/,'m'],[/^(кг|килограмм[аов]*|kg)$/,'kg'],[/^(т|тн|тонн[аы]?|метрическая тонна.*|метрикалык тонна.*|ton+e?)$/,'t'],
  [/^(шт|штук[аи]?|даана|ед|единиц[аы]?|pcs|piece)$/,'pc'],[/^(л|литр[аов]*|l)$/,'l'],[/^(м2|м²|кв\.?\s*м|квадратный метр)$/,'m2'],[/^(м3|м³|куб\.?\s*м|кубический метр)$/,'m3'],[/^(упак|упаковк[аи]|пачк[аи]|таңгак)$/,'pack']]
export function unitKey(raw){
  const u=String(raw||'').toLowerCase().replace(/^\s*\d+\s*/,'').split(/[;,(]/)[0].trim().replace(/\.$/,'')
  return UNITS.find(([re])=>re.test(u))?.[1]||u
}
// A close analogue still counts toward the total when its price is per the same unit as the tender line.
export const usable=(o,row)=>o?.price>0&&(o.exact||!!o.unit&&!!row?.unit&&unitKey(o.unit)===unitKey(row.unit))
export function estimatePrices(rows,offers,manual,rates){
  const prices={},converted=new Set()
  rows.forEach((row,i)=>{
    if(i in manual){prices[i]=manual[i];return}
    const o=offers[i]
    if(!usable(o,row)||row.unresolved||row.qty==null||row.spec?.length+(row.context?.length||0)>5997)return
    const rate=o.currency==='KGS'?1:rates[o.currency]?.rate
    if(!rate)return
    if(o.currency!=='KGS')converted.add(o.currency)
    prices[i]=Math.round(o.price*rate*1e6)/1e6
  })
  return {prices,converted,...totals(rows,prices)}
}
