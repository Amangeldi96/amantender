import React,{useRef,useState,useEffect} from 'react'
import {Search,Package,ArrowUp,Calculator as Icon,X,Sparkles,ArrowUpRight,ArrowRight} from 'lucide-react'
import {materials,combine,estimatePrices,generic,usable} from './estimate.mjs'
import {readSpecs,relevant} from './specs'
import './calculator.css'

const hosts=['zakupki.gov.kg','zakupki.okmot.kg']
const fmt=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:6})
async function analyze(number,items,signal,progress){
  const known=items.find(i=>i.number===number)
  async function read(host,lot){
    const q=new URLSearchParams({host,number})
    if(lot!=null)q.set('lot',lot)
    const res=await fetch('/api/detail?'+q,{signal:AbortSignal.any([signal,AbortSignal.timeout(45000)])})
    if(!res.ok)throw Error()
    return res.json()
  }
  let data,host
  for(const h of known?[known.host,...hosts.filter(h=>h!==known.host)]:hosts){
    signal.throwIfAborted()
    try{
      const result=await read(h)
      if(result.blocks&&(known?.host===h||result.blocks.some(b=>b.value===number))){data=result;host=h;break}
    }catch{}
  }
  if(!data)throw Error('Тендер табылган жок же портал жооп берген жок. Номерди текшерип, кайра издеңиз.')
  const field=re=>data.blocks.find(b=>re.test(b.label))?.value
  const title=known?.title||field(/наименование закупки|purchase name|сатып алуунун аталышы/i)||number
  const budget=known?.amount||field(/планируемая сумма|planned amount/i)
  const url=known?.url||'https://'+host+'/popp/view/order/view.xhtml?id='+number.slice(6)
  const lots=data.blocks.filter(b=>b.lot!=null)
  const review=[],drawings=[],failed=[],rows=[],errors=[],docs=[...(data.docs||[])]
  async function inspect(attachments,id){
    const unique=attachments.filter(([url],i)=>attachments.findIndex(([u])=>u===url)===i)
    const spec=await readSpecs(unique,id,signal,progress,available())
    drawings.push(...spec.images)
    failed.push(...spec.failed)
    review.push(...spec.review)
    return spec.rows
  }
  const shared=(data.docs||[]).filter(([,name])=>relevant(name,lots.length>0))
  const sharedSheets=new Map()
  const normalize=t=>t.toLowerCase().replace(/[^\p{L}0-9]/gu,'')
  function matching(parts,context,id){
    if(lots.length<2||!parts.some(p=>p.recipient))return parts
    const relevant=parts.filter(p=>p.recipient&&normalize(p.recipient)===normalize(context))
    const index=Number(id.match(/L(\d+)/)?.[1])
    const exact=relevant.filter(p=>Number(p.ordinal)===index)
    return exact.length?exact:relevant.length===1?relevant:[]
  }
  let cursor=0,done=0
  async function worker(){
    while(cursor<lots.length){
      signal.throwIfAborted()
      const b=lots[cursor++]
      const id=b.cells[0]
      try{
        const info=await read(host,b.lot).catch(()=>read(host,b.lot))
        let lines=materials(info.rows,id)
        const context=b.cells[1]?.replace(/^Наименование лота\s*/i,'')||title
        const attachments=[...(info.docs||[])]
        if(lots.length===1){
          for(const doc of shared)if(!attachments.some(([,n])=>n===doc[1]))attachments.push(doc)
        }
        const parts=[]
        for(const doc of attachments){
          const sheet=lots.length>1&&/\.xlsx$/i.test(doc[1])&&/\d+\s*лот/i.test(doc[1])
          if(sheet&&!sharedSheets.has(doc[1]))sharedSheets.set(doc[1],inspect([doc],id))
          const parsed=await (sheet?sharedSheets.get(doc[1]):inspect([doc],id))
          const selected=matching(parsed,context,id)
          if(sheet&&!parsed.some(r=>r.recipient)){errors.push(id);continue}
          if(selected.length)parts.push(...selected.map(r=>({...r,lot:id})))
        }
        const seen=new Set()
        lines=combine(lines,parts.filter(r=>{
          const key=JSON.stringify([r.name,r.unit,r.qty,r.spec])
          if(seen.has(key))return false
          seen.add(key);return true
        }),context)
        if(!lines.length||lines.some(r=>r.unresolved))errors.push(id)
        rows.push(...lines)
        docs.push(...info.docs||[])
      }catch{signal.throwIfAborted();errors.push(id)}
      progress('Лоттор текшерилүүдө · '+(++done)+' / '+lots.length)
    }
  }
  await Promise.all([worker(),worker()])
  signal.throwIfAborted()
  if(lots.length!==1||!rows.length){
    const remaining=shared.filter(([,name])=>!review.includes(name))
    const parts=await inspect(remaining,'ТЗ')
    if(parts.length){
      if(!rows.length||rows.every(generic)){
        rows.splice(0,rows.length,...combine([],parts,title))
      }else{
        const merged=rows.flatMap(r=>combine([r],matching(parts,r.context||title,r.lot),r.context||title))
        rows.splice(0,rows.length,...merged)
      }
    }
  }
  rows.sort((a,b)=>a.lot.localeCompare(b.lot))
  return {title,number,url,budget,rows,docs,errors,drawings,failed,review,lots:lots.map(b=>b.cells)}
}

const local=()=>location.port==='4186'||document.documentElement.dataset.cloud==='true'
// On the hosted site (Vercel, Telegram Mini App) the estimate runs in api/estimate.mjs.
const available=()=>local()||location.protocol==='https:'
const endpoint=()=>local()?'/api/ai':'/api/estimate'
function Listing({offer}){
  if(!offer)return <small>Баасы табылган жок. Бирдик баасын кол менен киргизиңиз.</small>
  if(offer.error)return <small role="alert">Бааны издөө кызматы жооп берген жок.</small>
  return <div className="listing">
    {offer.image&&<a href={offer.url} target="_blank" rel="noreferrer"><img src={offer.image} alt={offer.title}/></a>}
    <div>
      <small>{offer.local?'Кыргызстан':offer.country+' · Кыргызстанда талапка ылайык баа табылган жок'} · {offer.exact?'Талапка ылайык':'Окшош товар'} · Текшерилди {new Date(offer.checked).toLocaleDateString('ru-RU')}</small>
      <a href={offer.url} target="_blank" rel="noreferrer">{offer.title} <ArrowUpRight size={15}/></a>
      <strong>{offer.price>0?fmt(offer.price)+' '+(offer.currency==='KGS'?'сом':offer.currency)+' / '+offer.unit:'Баасы жарыяланган эмес · Сатуучудан тактаңыз'}</strong>
      {offer.price>0&&<small>Болжолдуу баа · Сатуучудан тактаңыз</small>}
      <small>{offer.note}</small>
      <a href={offer.url} target="_blank" rel="noreferrer">Товардын барагын ачуу · {new URL(offer.url).hostname} ↗</a>
    </div>
  </div>
}

export default function Calculator({items,initial=''}){
  const dialog=useRef(null)
  const controller=useRef(null)
  const [input,type]=useState(initial)
  const [busy,progress]=useState('')
  const [result,set]=useState(null)
  const [ai,answer]=useState('')
  const [error,warn]=useState('')
  const [offers,display]=useState({})
  const [searching,search]=useState(false)
  const [refining,refine]=useState(null)
  const [notice,notify]=useState('')
  async function deeper(i){
    const row=rows[i],signal=controller.current.signal
    refine(i);notify('')
    try{
      const res=await fetch(endpoint(),{method:'POST',signal:AbortSignal.any([signal,AbortSignal.timeout(275000)]),
        headers:{'Content-Type':'application/json','X-Tender':'1'},
        body:JSON.stringify({action:'market',rows:[{name:row.name,unit:row.unit,spec:[row.context,row.spec.slice(0,5300),'Завод, дилеры, прайс-листы производителей. Нужна цена за единицу и точное совпадение модели.'].filter(Boolean).join(' · ')}]})})
      const data=await res.json()
      if(signal.aborted)return
      const o=data.offers?.[0]
      if(!res.ok||data.partial&&!o)throw Error()
      if(!o||(!o.price&&offers[i]?.url)||(!o.exact&&offers[i]?.exact&&offers[i].price))notify('Такыраак сунуш табылган жок. Мурунку жыйынтык сакталды.')
      else{
        display(old=>({...old,[i]:{...o,checked:data.checked}}))
        notify('Издөө жаңырды · '+o.title)
      }
    }catch{if(!signal.aborted)notify('Издөө кызматы жооп берген жок. Кайра аракет кылыңыз.')}
    finally{if(!signal.aborted)refine(null)}
  }
  async function findPrices(rows,signal){
    if(!rows.length||!available())return
    search(true)
    const resolved={}
    let cursor=0
    async function worker(){
      while(cursor<rows.length&&!signal.aborted){
        const start=cursor
        cursor+=3
        const batch=rows.slice(start,cursor).map(({name,spec,unit,context})=>({name:name.slice(0,180),spec:[context,spec].filter(Boolean).join(' · ').slice(0,6000),unit:unit.slice(0,60)}))
        let result
        try{
          const res=await fetch(endpoint(),{method:'POST',signal:AbortSignal.any([signal,AbortSignal.timeout(275000)]),
            headers:{'Content-Type':'application/json','X-Tender':'1'},body:JSON.stringify({action:'market',stream:true,rows:batch})})
          if(res.ok){
            const reader=res.body.pipeThrough(new TextDecoderStream()).getReader()
            let buffer=''
            while(true){
              const part=await reader.read()
              buffer+=part.value||''
              const lines=buffer.split('\n')
              buffer=lines.pop()
              if(part.done&&buffer)lines.push(buffer)
              for(const line of lines){
                const event=JSON.parse(line)
                const offer=event.offer
                if(offer&&!signal.aborted)display(old=>({...old,[start+offer.index]:{...offer,checked:Date.now()}}))
                else result=event
              }
              if(part.done)break
            }
          }
        }catch{}
        if(signal.aborted)return
        const entries={}
        batch.forEach((_,j)=>{
          const index=start+j
          const o=result?.offers?.[j]
          entries[index]=o?{...o,checked:result.checked}:result?.offers&&!result.partial?null:{error:true}
        })
        Object.assign(resolved,entries)
        display(old=>{
          const next={...old}
          for(const [i,o] of Object.entries(entries))if(!old[i]?.url||o?.url)next[i]=o
          return next
        })

      }
    }
    await Promise.all([worker(),worker()])
    if(signal.aborted)return
    // A supplier price list may cover several items split across search batches.
    const retry=[]
    for(const [i,row] of rows.entries()){
      if(resolved[i]?.price||row.unresolved)continue
      const catalogues=[...new Set(rows.flatMap((r,j)=>{
        const o=resolved[j]
        return r.lot===row.lot&&o?.exact&&o.price&&/\.pdf(?:[?#]|$)/i.test(o.url)?[o.url]:[]
      }))]
      if(catalogues.length)retry.push({i,name:row.name,unit:row.unit,spec:[row.context,row.spec].join(' ').slice(0,3800)+' Сверь точный артикул в найденных прайс-листах поставщиков, в том числе через поиск по домену: '+catalogues.slice(0,3).join(' ')})
    }
    for(let offset=0;offset<retry.length&&!signal.aborted;offset+=3){
      const group=retry.slice(offset,offset+3)
      try{
        const response=await fetch(endpoint(),{method:'POST',signal:AbortSignal.any([signal,AbortSignal.timeout(275000)]),
          headers:{'Content-Type':'application/json','X-Tender':'1'},
          body:JSON.stringify({action:'market',rows:group})})
        const data=await response.json()
        if(signal.aborted)return
        const updates={}
        group.forEach(({i},j)=>{
          const o=data.offers?.[j]
          if(o?.price&&o.exact)updates[i]={...o,checked:data.checked}
        })
        display(old=>({...old,...updates}))
      }catch{}
    }
    if(!signal.aborted)search(false)
  }
  const [manual,edit]=useState({})
  const [rates,setRates]=useState({})
  useEffect(()=>()=>controller.current?.abort(),[])
  async function run(e){
    e?.preventDefault()
    const number=input.replace(/[№\s]/g,'')
    if(!/^\d{12,16}$/.test(number)){warn('Тендердин 12–16 сандан турган номерин жазыңыз.');return}
    controller.current?.abort()
    const c=new AbortController()
    controller.current=c
    const {signal}=c
    refine(null);notify('');dialog.current.scrollTop=0
    progress('Тендер изделүүдө…');warn('');answer('');set(null);edit({});display({});search(false)
    try{
      setRates({})
      if(available())fetch(endpoint(),{method:'POST',signal,headers:{'Content-Type':'application/json','X-Tender':'1'},
        body:JSON.stringify({action:'rates'})}).then(r=>r.json()).then(d=>{if(!signal.aborted)setRates(d)}).catch(()=>{})
      const report=await analyze(number,items,signal,t=>{if(!signal.aborted)progress(t)})
      if(signal.aborted)return
      set(report)
      void findPrices(report.rows,signal)
      progress('ИИ кыргызча түшүндүрмө даярдап жатат…')
      try{
        if(!available())throw Error()
        const source=JSON.stringify({title:report.title,lots:report.lots,rows:report.rows,missing:report.errors})
        const res=await fetch(endpoint(),{method:'POST',signal:AbortSignal.any([signal,AbortSignal.timeout(50000)]),
          headers:{'Content-Type':'application/json','X-Tender':'1'},
          body:JSON.stringify({action:'explainMaterials',source:source.slice(0,24000)})})
        const {summary}=await res.json()
        if(!summary)throw Error()
        if(!signal.aborted)answer(summary+(source.length>24000?'\nИИ маалыматтын алгачкы бөлүгүн гана талдады.':''))
      }catch{if(!signal.aborted)answer('ИИ жеткиликсиз. Порталдын маалыматы боюнча эсеп төмөндө көрсөтүлдү.')}
    }catch(err){if(!signal.aborted)warn(err.message)}
    finally{if(!signal.aborted)progress('')}
  }
  const rows=result?.rows||[]
  const found=Object.values(offers).filter(o=>o?.price>0).length
  const {prices,converted,costs,count,sum,units}=estimatePrices(rows,offers,manual,rates)
  const partial=result&&(result.failed.length||result.errors.length||count<rows.length||rows.some(r=>r.conflict))
  const foreign=new Map()
  rows.forEach((r,i)=>{
    const o=offers[i]
    if(usable(o,r)&&o.currency!=='KGS'&&r.qty!=null&&prices[i]==null&&r.price==null&&!r.unresolved){
      foreign.set(o.currency,(foreign.get(o.currency)||0)+Math.round(o.price*r.qty*100)/100)
    }
  })
  return <>
    <button className="calcOpen" onClick={()=>{dialog.current.showModal();if(initial&&!result)run()}}><Icon size={18}/>Материал эсептөө</button>
    <dialog className="estimate" aria-label="Материал эсептөө" ref={dialog} onClick={e=>e.stopPropagation()}
      onClose={()=>{controller.current?.abort();progress('');search(false);set(null)}}>
      <div className="calcHead"><strong><Sparkles size={18}/> Ai Tender · ИИ жардамчы</strong>
        <button aria-label="Жабуу" onClick={()=>dialog.current.close()}><X size={18}/></button></div>
      <h2>Материал эсептөө</h2>
      <p>Тендердин номерин киргизиңиз. Товарларды, санын жана сатуучуларды табам.</p>
      <form onSubmit={run}>
        <input aria-label="Тендердин номери" inputMode="numeric" value={input} onChange={e=>type(e.target.value)} placeholder="Мисалы, 26121631077710"/>
        <button className="calculateNow" disabled={!!busy||!input.trim()||searching&&input.trim()===result?.number}><span>Эсептөө</span><ArrowRight size={17}/></button>
      </form>
      <small>Ачык ТЗ жана товарлар OpenAI аркылуу талданат. Сиз киргизген баалар браузерде калат.</small>
      {busy&&<p role="status">{busy}</p>}
      {error&&<p role="alert">{error}</p>}
      {result&&<>
        <div className="calcSummary">
          <div className="calcIntro"><div>
          <a href={result.url} target="_blank" rel="noreferrer">№ {result.number} <ArrowUpRight size={16}/></a>
          <h3>{result.title}</h3>
          {result.budget&&<small>Пландалган бюджет · {result.budget} сом</small>}
          <p>{result.lots.length} лот · {rows.length} позиция</p>
          {[...units].map(([u,n])=><b key={u}>{fmt(n)} {u}</b>)}
          </div>
          {result.drawings.slice(0,1).map(({image,source,lot},i)=><details key={i} open>
            <summary>Тендердин чиймеси · {lot}</summary>
            <a href={image} download={source+'.jpg'}><img className="specDrawing" src={image} alt={source}/></a>
          </details>)}
          </div>
          {result.review.length>0&&<small>Окулган тиркемелер · {[...new Set(result.review)].join(', ')}</small>}
          {result.failed.length>0&&<p role="alert">Окулган жок · {result.failed.join(', ')}</p>}
          {ai&&<div className="calcText"><strong><Sparkles size={16}/> Тендер боюнча талдоо</strong>{ai}</div>}
          {(!rows.length||result.errors.length>0)&&<p role="alert">Толук эсеп үчүн лотторду жана тиркемелерди текшериңиз · {result.errors.join(', ')}</p>}
        </div>
        {rows.length>0&&<>
          <div className="calcStatus" role="status"><Package size={18}/><span>{!available()?'Дүкөндөрдү издөө үчүн жергиликтүү серверди ачыңыз.':searching?(Object.keys(offers).length===rows.length?'Прайс-листтер такталууда…':'Баалар изделүүдө · '+Object.keys(offers).length+' / '+rows.length):'Издөө аяктады'} </span><strong>Баа табылды · {found}/{rows.length}</strong></div>
          <p>Алгач Кыргызстандан, андан кийин чет өлкөдөн издейбиз. Суммага бирдиги дал келген баалар кирет, окшош товарлар «Окшош товар» деп белгиленет. Жеткирүү жана бажы чыгымдары кошулган жок.</p>
          {converted.size>0&&<div className="fxInfo"><a href="https://www.nbkr.kg/" target="_blank" rel="noreferrer">Улуттук банктын курсу ↗</a>
            {[...converted].map(code=><span key={code}>1 {code} = {fmt(rates[code].rate)} сом · {rates[code].date}</span>)}</div>}
          {rows.map((r,i)=><div key={i} className="calcItem"><div className="calcLine">
            <div><small>{r.lot} · {r.source||r.name}</small>{r.source&&<strong>{r.name} </strong>}{r.spec}</div>
            <strong>{r.qty==null?'Саны жок':fmt(r.qty)} {r.unit}</strong>
            <input type="number" step="any" min="0" placeholder="Баасы, сом" aria-label={'Бирдик баасы '+(i+1)} value={prices[i]??r.price??''} onChange={e=>edit({...manual,[i]:e.target.value})}/>
            <strong>{costs[i]==null?'—':fmt(costs[i])+' сом'}</strong>
          </div>
          {r.planned>0&&<small>ТЗ боюнча пландалган бирдик баасы · {fmt(r.planned)} сом</small>}
          {r.spec.length+(r.context?.length||0)>5997&&<small>Издөөгө ТЗнын алгачкы 6 000 белгиси кирди. Калган талаптарды тиркемеден тактаңыз.</small>}
          {r.conflict&&<p role="alert">ТЗ менен лоттун саны айырмаланат. Сумманы текшериңиз.</p>}
          {usable(offers[i],r)&&!r.unresolved&&r.qty!=null&&<small>Болжолдуу эсеп · {fmt(r.qty)} × {fmt(offers[i].price)} = {fmt(Math.round(r.qty*offers[i].price*100)/100)} {offers[i].currency}</small>}
          {i in offers?<Listing offer={offers[i]}/>:searching&&<small>Дүкөндөр текшерилүүдө…</small>}
          {available()&&!searching&&(!offers[i]?.price||!offers[i]?.exact)&&<button className="refineBtn" disabled={refining!=null} onClick={()=>deeper(i)}><Search size={15}/>{refining===i?'Кеңири издөө жүрүүдө…':'Кеңири издөө'}</button>}
          </div>)}
          {notice&&<p role="status">{notice}</p>}
          <div className="calcTotal"><span>{!partial?'Болжолдуу сумма':'Жарым-жартылай эсеп'} · {count}/{rows.length}</span>
            {count>0&&<strong>{fmt(sum)} сом</strong>}
            {[...foreign].map(([code,n])=><strong key={code}>{fmt(n)} {code}</strong>)}
            <button aria-label="Жогору" onClick={()=>dialog.current.scrollTo({top:0,behavior:'smooth'})}><ArrowUp size={16}/></button></div>
        </>}
        {result.docs.length>0&&<details><summary>Тиркемелер · {result.docs.length}</summary>
          <p>Саптардагы сандарды жана мүнөздөмөлөрдү түп нуска менен салыштырыңыз.</p>
          {result.docs.map(([url,name],i)=><a key={i} href={url} target="_blank" rel="noreferrer">{name} ↗</a>)}</details>}
      </>}
    </dialog>
  </>
}
