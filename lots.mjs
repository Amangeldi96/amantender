import {details} from './details.mjs'
import {load} from 'cheerio'
export async function openLot(url,key,session){
  const [,suffix='lotsTable',index]=String(key).match(/^(?:(lotsTable\d+)-)?(\d+)$/)||[]
  if(index===undefined)throw Error('Unknown lot')
  const signal=AbortSignal.timeout(20000)
  const res=await fetch(url,{signal,redirect:'error'})
  if(!res.ok)throw Error(String(res.status))
  const $=load(await res.text())
  const grid=$('[id$=":'+suffix+'"]').first()
  const table=grid.attr('id'),form=grid.closest('form')
  const target=new URL(form.attr('action'),url)
  if(!table||target.origin!==new URL(url).origin||!grid.find('tr[data-ri="'+index+'"] .ui-row-toggler').length)throw Error('Unknown lot')
  const cookie=res.headers.getSetCookie().map(s=>s.split(';')[0]).join('; ')
  if(session)session.cookie=cookie
  const body=new URLSearchParams({'javax.faces.partial.ajax':'true','javax.faces.source':table,
    'javax.faces.partial.execute':table,'javax.faces.partial.render':table,[table]:table,
    [table+'_rowExpansion']:'true',[table+'_expandedRowIndex']:String(index),
    [table+'_encodeFeature']:'true',[form.attr('id')]:form.attr('id'),
    'javax.faces.ViewState':form.find('[name="javax.faces.ViewState"]').val()})
  const r=await fetch(target,{method:'POST',signal,redirect:'error',body,headers:{cookie,'Faces-Request':'partial/ajax'}})
  if(!r.ok)throw Error(String(r.status))
  return load(await r.text(),{xml:true})('update').filter((_,n)=>n.attribs.id===table).first().text()
}
export async function lotDetails(order,index,session){
  const fragment=await openLot(order.url,index,session)

  const $=load(fragment,{},false)
  if(!$('.ui-expanded-row-content').length)throw Error('Missing expansion')
  $('script,style,.ui-tooltip').remove()
  const rows=[],docs=new Map()
  $('a[href*="download"]').each((_,a)=>{
    const link=new URL($(a).attr('href'),order.url)
    if(link.origin===new URL(order.url).origin&&link.pathname==='/popp/download'&&link.searchParams.get('key'))
      docs.set(link.href,$(a).text().trim()||'Документ '+(docs.size+1))
  })
  const text=n=>$(n).text().replace(/\s+/g,' ').trim()
  $('br').after(' ')
  $('table').each((_,table)=>{
    const headers=$(table).find('> thead th').toArray().map(text)
    $(table).find('> tbody > tr').each((_,tr)=>{
      if($(tr).find('table').length)return
      const fields=$(tr).children('td').toArray().map((td,i)=>[headers[i]||'',text(td)]).filter(([,v])=>v)
      if(fields.length)rows.push(fields)
    })
  })
  $('p span.label').after(' ')
  const notes=$('p.extendtitle,p:has(span.label),h3').toArray().map(text).filter(t=>t&&!t.endsWith(':'))
  const files=[...docs].map(([url,name],i)=>[session?url:'/api/lot-file?'+new URLSearchParams({host:order.host,number:order.number,lot:index,file:i}),name])
  return {rows,notes,docs:files}
}




export async function downloadLotFile(order,index,file){
  const session={}
  const data=index===null?await details(order,session):await lotDetails(order,index,session)
  const [url,name]=data.docs[Number(file)]||[]
  if(!url)throw Error('Missing file')
  const response=await fetch(url,{redirect:'error',headers:{cookie:session.cookie,referer:order.url},signal:AbortSignal.timeout(30000)})
  if(!response.ok||response.headers.get('content-type')?.includes('text/html'))throw Error('Unavailable')
  return {response,name}
}

export async function sendLotFile(order,index,file,res){
  const {response,name}=await downloadLotFile(order,index,file)
  const stream=response.body[Symbol.asyncIterator]()
  let prefix=Buffer.alloc(0)
  while(prefix.length<5){
    const part=await stream.next()
    if(part.done)throw Error('Empty document')
    prefix=Buffer.concat([prefix,part.value])
  }
  const pdf=prefix.subarray(0,5).toString()==='%PDF-'
  res.setHeader('Content-Type',pdf?'application/pdf':'application/octet-stream')
  res.setHeader('Content-Disposition',(pdf?'inline':'attachment')+"; filename*=UTF-8''"+encodeURIComponent(name))
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Cache-Control','no-store')
  const {pipeline}=await import('node:stream/promises')
  async function* content(){yield prefix;yield* stream}
  await pipeline(content(),res)
}

