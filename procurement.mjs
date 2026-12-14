import './portal-ca.mjs'
import {regionalSearch} from './regions.mjs'
import {setTimeout as pause} from 'node:timers/promises'
export const portals=['zakupki.gov.kg','zakupki.okmot.kg']
export function date(s){
  const m=s?.match(/^(\d\d)\.(\d\d)\.(\d{4}) (\d\d:\d\d)/)
  return m ? Date.parse(m[3]+'-'+m[2]+'-'+m[1]+'T'+m[4]+':00+06:00') : NaN
}
function clean(s){
  return s.replace(/<span[^>]*>.*?<\/span>/s,'').replace(/<[^>]+>/g,' ')
    .replace(/&nbsp;|&#160;/g,' ').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&').replace(/\s+/g,' ').trim()
}
export function parse(html,host){
  const rows=[]
  for(const [,id,row] of html.matchAll(/<tr data-ri="\d+" data-rk="(\d+)"[^>]*>(.*?)<\/tr>/gs)){
    const [number,buyer,type,title,,,amount,published,deadline]=Array.from(row.matchAll(/<td[^>]*>(.*?)<\/td>/gs),m=>clean(m[1]))
    if(!title || !number || !date(published) || !date(deadline)) throw Error('Unexpected order format')
    rows.push({host,number,buyer,type,title,amount,published,deadline,url:'https://'+host+'/popp/view/order/view.xhtml?id='+id})
  }
  if(!rows.length) throw Error('No rows')
  return rows
}
export async function collect(host,items,timeout=110000,goodsOnly=false){
  const base='https://'+host+'/popp/view/order/list.xhtml'
  const signal=AbortSignal.timeout(timeout)
  const res=await fetch(base,{signal,redirect:'error'})
  if(!res.ok) throw Error(String(res.status))
  let html=await res.text()
  const cookie=res.headers.getSetCookie().map(s=>s.split(';')[0]).join('; ')
  html=await regionalSearch(html,base,cookie,signal)
  const table=html.match(/DataTable","[^"]+",\{id:"([^"]+)",paginator/)?.[1]
  const form=table?.split(':')[0]
  let view=html.match(/name="javax.faces.ViewState"[^>]*value="([^"]+)"/)?.[1]
  const known=new Set([...items.values()].filter(i=>i.host===host).map(i=>i.url))
  const today=new Date(Date.now()+21600000).toISOString().slice(0,10).split('-').reverse().join('.')
  let previous
  for(let page=0;page<80;page++){
    const rows=parse(html,host)
    if(previous===rows[0].url) throw Error('Repeated page')
    previous=rows[0].url
    for(const row of rows) items.set(row.url,row)
    const relevant=goodsOnly?rows.filter(r=>/^(товары|goods|товарлар)$/iu.test(r.type)):rows
    if(rows.length<10 || (relevant.length && relevant.every(r=>known.has(r.url))) || ((!known.size||goodsOnly) && rows.at(-1).published.slice(0,10)!==today)) return
    if(!table||!view) throw Error('Missing paginator')
    await pause(650)
    const body=new URLSearchParams({'javax.faces.partial.ajax':'true','javax.faces.source':table,
      'javax.faces.partial.execute':table,'javax.faces.partial.render':table,
      [table]:table,[table+'_pagination']:'true',[table+'_first']:String((page+1)*10),
      [table+'_rows']:'10',[table+'_encodeFeature']:'true',[form]:form,'javax.faces.ViewState':view})
    const next=await fetch(base+'?cid=1',{method:'POST',signal,redirect:'error',body,headers:{cookie,'Faces-Request':'partial/ajax'}})
    if(!next.ok) throw Error(String(next.status))
    html=await next.text()
    view=html.match(/<update id="[^"]*javax.faces.ViewState[^"]*"><!\[CDATA\[([^\]]+)/)?.[1]||view
  }
  throw Error('Page limit')
}



