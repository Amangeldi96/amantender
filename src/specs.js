import {unzipSync,strFromU8} from 'fflate'
import {numeric} from './estimate.mjs'

const nodes=(node,tag)=>Array.from(node.getElementsByTagNameNS('*',tag))
export function tableRows(xml,lot,source){
  const doc=new DOMParser().parseFromString(xml,'application/xml')
  const rows=[]
  for(const table of nodes(doc,'tbl')){
    rows.push(...parseCells(nodes(table,'tr').map(tr=>nodes(tr,'tc').map(cell=>nodes(cell,'t').map(t=>t.textContent).join('').replace(/\s+/g,' ').trim())),lot,source))
  }
  return rows
}

function parseCells(table,lot,source){
    const rows=[]
    let planned=-1,org=-1,ordinal=-1
    let name=-1,qty=-1,unit=-1,spec=-1
    for(const cells of table){
      const q=cells.findIndex(v=>/^(количество|кол[-. ]*во|саны|quantity)/i.test(v))
      if(q>=0){
        qty=q
        org=cells.findIndex(v=>/наименование организации|заказчик|получатель/i.test(v))
        ordinal=cells.findIndex(v=>/^№$|номер лота|№ лота/i.test(v?.trim()))
        name=cells.findIndex((v,i)=>i!==org&&/наименование|аталышы|товар|название|name/i.test(v))
        if(name<0)name=cells.findIndex(v=>/^ОКГЗ/i.test(v))
        planned=cells.findIndex(v=>/планируемая цена за единицу/i.test(v))
        unit=cells.findIndex(v=>/единица|ед\.?\s*изм|бирдиги|unit/i.test(v))
        spec=cells.findIndex(v=>/характеристик|спецификац|описание|чертеж/i.test(v))
        continue
      }
      const n=numeric(cells[qty])
      if(!cells[name]||!n||/^(итого|всего)/i.test(cells[name]))continue
      rows.push({lot,recipient:cells[org],ordinal:cells[ordinal],planned:numeric(cells[planned]),name:cells[name],qty:n,unit:cells[unit]||'',spec:spec===name?'':cells[spec]||'',source,price:null})
    }
    return rows
}

function spreadsheet(files,lot,source){
  const xml=name=>new DOMParser().parseFromString(strFromU8(files[name]),'application/xml')
  const strings=files['xl/sharedStrings.xml']?nodes(xml('xl/sharedStrings.xml'),'si').map(si=>si.textContent.trim()):[]
  return Object.keys(files).filter(path=>/^xl\/worksheets\/sheet\d+\.xml$/.test(path)).flatMap(path=>{
    const table=nodes(xml(path),'row').map(row=>{
      const cells=[]
      for(const c of nodes(row,'c')){
        const letters=c.getAttribute('r')?.match(/^[A-Z]{1,3}/)?.[0]
        if(!letters)continue
        const i=[...letters].reduce((n,ch)=>n*26+ch.charCodeAt(0)-64,0)-1
        const v=nodes(c,'v')[0]?.textContent||''
        cells[i]=c.getAttribute('t')==='s'?strings[Number(v)]:c.getAttribute('t')==='inlineStr'?c.textContent.trim():v
      }
      return cells
    })
    return parseCells(table,lot,source)
  })
}

async function readWord(docs,lot,signal){
  const rows=[],images=[],failed=[]
  for(const [url,source] of docs){
    try{
      if(!url.startsWith('/api/lot-file?'))throw Error()
      const res=await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(40000)])})
      if(!res.ok||Number(res.headers.get('content-length'))>12000000)throw Error()
      const reader=res.body.getReader(),parts=[]
      let size=0
      while(true){
        const {done,value}=await reader.read()
        if(done)break
        if((size+=value.length)>12000000){await reader.cancel();throw Error()}
        parts.push(value)
      }
      let remaining=10000000
      const files=unzipSync(new Uint8Array(await new Blob(parts).arrayBuffer()),{filter:f=>{
        if(!/^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/.test(f.name)&&!/^word\/(document\.xml|media\/[^/]+\.(jpe?g|png))$/i.test(f.name))return false
        if((remaining-=f.originalSize)<0)throw Error()
        return true
      }})
      if(/\.xlsx$/i.test(source)){rows.push(...spreadsheet(files,lot,source));continue}
      const xml=strFromU8(files['word/document.xml'])
      rows.push(...tableRows(xml,lot,source))
      for(const [path,bytes] of Object.entries(files)){
        if(!path.startsWith('word/media/')||images.length>=6)continue
        const image=await new Promise((resolve,reject)=>{
          const r=new FileReader()
          r.onload=()=>resolve(r.result)
          r.onerror=reject
          r.readAsDataURL(new Blob([bytes],{type:path.endsWith('.png')?'image/png':'image/jpeg'}))
        })
        images.push({source,image,lot})
      }
    }catch{signal.throwIfAborted();failed.push(source)}
  }
  return {rows,images,failed}
}

const general=/реквизит|rekvizit|инструкц|instrukts|priglashenie|документация о закупке|deklaratsi|контракт|антикоррупц|доверенност|проект договора|проект контракта|образец|деклараци|устав|квалификац|доверенност|банковск|проект соглашения|подач[аи] предложен|регистрац|протокол|портал|форм[аы] предложен|шаблон/i
const technical=/тех|специф|\bts\b|т[. _-]*з|ведомост|перечень|смет|детал|потребност|описани|талап|тизме|задани|материал|приложени|specification/i
export function relevant(name,global=false){
  if(general.test(name)&&!technical.test(name))return false
  return !global||technical.test(name)||/\.(xlsx?|csv)$/i.test(name)
}

// The PC server answers on /api/ai; the hosted site (Vercel, Telegram Mini App) on /api/estimate.
export const aiEndpoint=()=>location.port==='4186'||document.documentElement.dataset.cloud==='true'?'/api/ai':'/api/estimate'
export async function readSpecs(docs,lot,signal,progress,available){
  const rows=[],images=[],failed=[],review=[]
  const seen=new Set()
  for(const [url,source] of docs){
    if(!relevant(source))continue
    if(!/\.(pdf|docx?|xlsx?|csv|txt|png|jpe?g|webp)$/i.test(source)){
      failed.push(source)
      continue
    }
    signal.throwIfAborted()
    progress('ТЗ окулууда · '+source)
    let extracted=[],pictures=[]
    if(/\.(docx|xlsx)$/i.test(source)){
      const word=await readWord([[url,source]],lot,signal)
      extracted=word.rows
      pictures=word.images
      images.push(...pictures)
    }
    if(!extracted.length&&available&&(!pictures.length||technical.test(source))){
      try{
        const response=await fetch(aiEndpoint(),{method:'POST',headers:{'Content-Type':'application/json','X-Tender':'1'},
          body:JSON.stringify({action:'technicalItems',file:url}),signal:AbortSignal.any([signal,AbortSignal.timeout(160000)])})
        if(!response.ok)throw Error()
        const data=await response.json()
        extracted=data.rows.filter(r=>r.name?.trim()).map(r=>({...r,qty:r.qty>0?r.qty:null,lot,source,price:null}))
      }catch{signal.throwIfAborted();failed.push(source);continue}
    }
    if(!extracted.length&&!pictures.length){failed.push(source);continue}
    review.push(source)
    const signature=JSON.stringify(extracted.map(r=>[r.name,r.qty,r.unit,r.spec,r.recipient]))
    if(!seen.has(signature))rows.push(...extracted)
    seen.add(signature)
  }
  return {rows,images,failed,review}
}
