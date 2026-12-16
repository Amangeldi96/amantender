export function draft(blocks,number){
  const field=re=>blocks.find(b=>re.test(b.label))?.value||''
  const opening=field(/вскрытия/i)
  const raw=opening||field(/срок подачи/i)
  const [,day,m,y]=raw.toLowerCase().match(/(\d{1,2})[. /-]+([а-я]+|\d{1,2})[. /-]+(\d{4})/)||[]
  const month=Number(m)||'января февраля марта апреля мая июня июля августа сентября октября ноября декабря'.split(' ').indexOf(m)+1
  const date=month?y+'-'+String(month).padStart(2,'0')+'-'+day.padStart(2,'0'):''
  const money=s=>s.replace(/\s/g,'').replace(',','.').match(/^\d+(?:\.\d+)?/)?.[0]||''
  const lots=blocks.filter(b=>b.lot!=null&&b.cells?.length).map(({cells:c})=>({
    name:c[0]+' · '+c[1].replace(/^наименование лота\s*/i,''),sum:money(c[2]?.replace(/^сумма\s*:?\s*/i,'')||'')
  }))
  if(!lots.length)lots.push({name:field(/наименование закупки/i),sum:money(field(/планируемая сумма/i))})
  const pct=re=>field(re).match(/(\d+(?:[.,]\d+)?)\s*%/)?.[1]?.replace(',','.')
  const a=pct(/обеспечение.*(заявки|предложения)|ГОПП/i),b=pct(/обеспечение исполнения контракта|ГОИК/i)
  return {opening,lots:lots.map(({sum,name})=>{
    const amount=p=>sum&&p?String(Math.round(Number(sum)*Number(p))/100):''
    return {number,org:field(/закупающая организация/i),date,name,sum,gopp:amount(a),goik:amount(b)}
  })}
}
