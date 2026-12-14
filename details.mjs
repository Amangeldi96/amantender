import {load} from 'cheerio'
const cache=new Map()
const clean=s=>s.replace(/\s+/g,' ').trim()
export function extract(html,url){
  const $=load(html)
  $('script,style,.ui-tooltip').remove()
  const panel=$('.ui-tabs-panel').first()
  const root=panel.length?panel:$('body')
  const docs=new Map(),blocks=[]
  root.find('a[href*="download"]').each((_,a)=>{
    const link=new URL($(a).attr('href'),url)
    if(link.origin===new URL(url).origin && link.pathname==='/popp/download' && link.searchParams.get('key'))
      docs.set(link.href,clean($(a).text())||'Документ '+(docs.size+1))
  })
  root.find('.label-group-view-public-title,.label,tr').each((_,el)=>{
    const node=$(el)
    if(node.is('.label-group-view-public-title')){
      blocks.push({heading:clean(node.text())})
    }else if(node.is('tr')){
      if(node.find('tr').length)return
      const cells=node.children('td').toArray().map(td=>{
        const cell=$(td).clone()
        cell.find('span,br').after(' ')
        return clean(cell.text())
      }).filter(Boolean)
      const table=node.closest('.ui-datatable').attr('id')?.split(':').pop()
      const index=node.attr('data-ri')
      const expandable=node.find('.ui-row-toggler').length && /^lotsTable\d*$/.test(table) && /^\d+$/.test(index)
      const lot=expandable ? (table==='lotsTable'?index:table+'-'+index) : undefined
      if(cells.length>1)blocks.push({cells,lot})
    }else if(!node.closest('tr').length){
      const value=clean(node.next().text())
      if(value)blocks.push({label:clean(node.text()),value})
    }
  })
  if(!blocks.some(b=>b.cells||b.value)) throw Error('No detail')
  return {blocks,docs:[...docs]}
}
export async function details(order,session){
  const cached=cache.get(order.url)
  if(!session&&cached?.until>Date.now())return cached.data
  const res=await fetch(order.url,{redirect:'error',signal:AbortSignal.timeout(15000)})
  if(!res.ok)throw Error(String(res.status))
  const data=extract(await res.text(),order.url)
  if(session){
    session.cookie=res.headers.getSetCookie().map(s=>s.split(';')[0]).join('; ')
    return data
  }
  data.docs=data.docs.map(([,name],file)=>['/api/lot-file?'+new URLSearchParams({host:order.host,number:order.number,file}),name])
  if(cache.size>=100)cache.delete(cache.keys().next().value)
  cache.set(order.url,{until:Date.now()+300000,data})
  return data
}




