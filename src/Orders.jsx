import TenderBase from './TenderBase'
import AmountFilter from './AmountFilter'
import Calculator from './Calculator'
import WhatsApp from './WhatsApp'
import AI from './AI'
import MobileNav from './MobileNav'
import React,{useState,useEffect} from 'react'
import {Sun,Moon,ChevronRight,ArrowUpRight,Search,Flame,Radio,FileText,X,Clock,Building2,CalendarClock,Wallet,ExternalLink} from 'lucide-react'
import './orders.css'
import './theme.css'
import './sidebar.css'
import {Menu,LayoutGrid,Copy,Check} from 'lucide-react'

const hosts=['zakupki.gov.kg','zakupki.okmot.kg']
const zone={timeZone:'Asia/Bishkek'}
const regions=['Бишкек','Чүй','Ысык-Көл','Нарын','Талас']
function when(s){
  const m=s?.match(/^(\d\d)\.(\d\d)\.(\d{4}) (\d\d:\d\d)/)
  return m?Date.parse(m[3]+'-'+m[2]+'-'+m[1]+'T'+m[4]+':00+06:00'):NaN
}
function money(s){
  const n=parseFloat(String(s||'').replace(/[\s\u00a0]/g,'').replace(/,(?=\d{3}(?:,|\.|$))/g,'').replace(',','.'))
  return isFinite(n)?n:0
}
function short(n){
  if(n>=1e9)return (n/1e9).toFixed(1).replace('.',',')+' млрд'
  if(n>=1e6)return (n/1e6).toFixed(1).replace('.',',')+' млн'
  if(n>=1e3)return Math.round(n/1e3)+' миң'
  return String(Math.round(n))
}
function left(deadline){
  const ms=when(deadline)-Date.now()
  if(!(ms>0))return {text:'Бүттү',level:'over'}
  const h=Math.floor(ms/3600000)
  if(h<24)return {text:h+' саат калды',level:'hot'}
  const d=Math.floor(h/24)
  return {text:d+' күн калды',level:d<=3?'warm':'cool'}
}
// Copy the tender number: Clipboard API where allowed, a hidden textarea in older WebViews (Telegram).
function CopyNumber({number}){
  const [done,setDone]=useState(false)
  async function copy(){
    try{await navigator.clipboard.writeText(number)}
    catch{
      const t=document.createElement('textarea')
      t.value=number;t.setAttribute('readonly','');t.style.position='fixed';t.style.opacity='0'
      document.body.append(t);t.select();document.execCommand('copy');t.remove()
    }
    setDone(true);setTimeout(()=>setDone(false),1500)
  }
  return <button type="button" className="copyNum" onClick={copy} aria-label={done?'Көчүрүлдү':'Номерди көчүрүү'} title={done?'Көчүрүлдү':'Номерди көчүрүү'}>
    {done?<Check size={16}/>:<Copy size={16}/>}
  </button>
}

export default function Orders(){
  const [selected,select]=useState(null)
  const [data,setData]=useState(null)
  const [error,setError]=useState(false)
  const [host,setHost]=useState('')
  const [query,setQuery]=useState('')
  const [period,setPeriod]=useState('today')
  const [limit,setLimit]=useState(40)
  const [minimum,setMinimum]=useState(()=>{
    try{
      const value=Number(localStorage.getItem('aman-minimum'))
      return Number.isSafeInteger(value)&&value>0?value:0
    }catch{return 0}
  })
  function applyMinimum(value){
    setMinimum(value)
    setLimit(40)
    try{localStorage.setItem('aman-minimum',String(value))}catch{}
  }
  const seen=React.useRef(null)
  const [fresh,setFresh]=useState({})
  useEffect(()=>{
    if(!data?.items)return
    const urls=data.items.map(i=>i.url)
    if(!seen.current){seen.current=new Set(urls);return}
    const added=data.items.filter(i=>!seen.current.has(i.url))
    if(!added.length)return
    added.forEach(i=>seen.current.add(i.url))
    const now=Date.now()
    setFresh(f=>{const n={...f};added.forEach(i=>n[i.url]=now);return n})
  },[data])
  useEffect(()=>{
    const t=setInterval(()=>setFresh(f=>{const n={};for(const k in f)if(Date.now()-f[k]<15*60000)n[k]=f[k];return n}),60000)
    return ()=>clearInterval(t)
  },[])
  useEffect(()=>{
    let closed=false,timer,loaded=false
    async function read(){
      let delay=10000
      try{
        const response=await fetch('/api/orders',{signal:AbortSignal.timeout(35000)})
        const next=await response.json()
        if(!Array.isArray(next.items)) throw Error()
        if(next.busy) delay=5000
        if(!closed){loaded=true;setData(next);setError(false)}
            }catch{
        if(!closed)setError(true)
        if(!loaded){
          try{
            const backup=await (await fetch('/orders.json')).json()
            if(!closed&&backup.items?.length){setData(backup);loaded=true}
          }catch{}
        }
      }
      if(!closed)timer=setTimeout(read,delay)
    }
    read()
    return ()=>{closed=true;clearTimeout(timer)}
  },[])
  const today=new Date().toLocaleDateString('ru-RU',zone)
  const todayCount=data?.items.filter(i=>i.published.startsWith(today)).length||0
  const items=(data?.items||[]).filter(i=>money(i.amount)>=minimum&&(period==='all'||i.published.startsWith(today))&&
    [i.title,i.buyer,i.number].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
  const rows=items.filter(i=>!host||i.host===host)
  const total=rows.reduce((s,i)=>s+money(i.amount),0)
  const hot=rows.filter(i=>{const l=left(i.deadline).level;return l==='hot'||l==='warm'}).length
  const live=data&&!data.busy&&!error
  const [day,setDay]=useState(()=>{
    try{return localStorage.getItem('aman-theme')==='day'}catch{return false}
  })
  function toggleTheme(){
    setDay(!day)
    try{localStorage.setItem('aman-theme',day?'night':'day')}catch{}
  }
  const modeLabel=day?'Түнкү режим':'Күндүзгү режим'
  const [expanded,expand]=useState(false)

  return <div className="orders" data-theme={day?'day':'night'}>
    {selected&&<Detail item={selected} close={()=>select(null)}/>}
      <aside className="amanSide" data-open={expanded}>
        <a className="brand" href="/" aria-label="Ai Tender — Башкы бет" onClick={e=>{
          if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return
          e.preventDefault()
          expand(false)
          setHost('');setQuery('');setPeriod('today');setLimit(40)
          window.history.replaceState(null,'','/')
          e.currentTarget.closest('.orders').scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
        }}><span className="mark" aria-hidden="true">A</span>Ai <em>Tender</em></a>
        <button className="menuToggle" aria-label="Меню" aria-expanded={expanded} onClick={()=>expand(!expanded)}>{expanded?<X/>:<Menu/>}</button>
        <nav aria-label="Башкы меню" onClick={e=>{if(e.target.closest('button')?.parentElement===e.currentTarget)expand(false)}}>
          <small>Иш бөлмөсү</small>
          <button className="current" onClick={e=>e.currentTarget.closest('aside').querySelector('.brand').click()}><LayoutGrid size={18}/>Тендерлер</button>
          <TenderBase/>
          <Calculator items={data?.items||[]}/>
          <small>Байланыш</small>
          <AI/><WhatsApp/>
          <button className="themeSwitch" type="button" aria-label={modeLabel} title={modeLabel} onClick={toggleTheme}>
            {day?<Moon size={18}/>:<Sun size={18}/>}<span>{modeLabel}</span>
          </button>
        </nav>
      </aside>
    <div className="orderWrap">
      <div className="orderLine">
        <span className={'pulse'+(live?' on':'')}><Radio size={15}/><span>{error?'Байланыш жок':live?<>LIVE<i> · ар мүнөт</i></>:'Текшерилүүдө'}</span></span>
      </div>
      <header className="hero">
        <p className="kicker">{today} · Бишкек убактысы · Товарлар гана</p>
        <h1>Жаңы <span>тендерлер.</span></h1>
        <div className="regions">{regions.map(r=><span key={r}>{r}</span>)}</div>
      </header>
      <div className="stats">
        <div><b>{rows.length}</b><small>{period==='today'?'бүгүнкү тендер':'бардык тендер'}</small></div>
        <div><b>{short(total)}</b><small>сом жалпы сумма</small></div>
        <div className="hotStat"><b><Flame size={26}/>{hot}</b><small>3 күндөн аз калды</small></div>
      </div>
      <div className="orderTools">
        <label><Search size={20}/><input type="search" placeholder="Аталышы, мекеме же тендердин номери…" value={query} onChange={e=>{setQuery(e.target.value);setLimit(40)}}/></label>
        <AmountFilter minimum={minimum} onChange={applyMinimum}/>
        <div className="seg" role="group" aria-label="Мезгил">
          {[['today','Бүгүн'],['all','Баары сакталган']].map(([v,t])=><button key={v} aria-pressed={period===v} onClick={()=>{setPeriod(v);setLimit(40)}}>{t}</button>)}
        </div>
      </div>
      <div className="orderTabs">{['',...hosts].map(h=><button key={h} aria-pressed={host===h} onClick={()=>{setHost(h);setLimit(40)}}>{h||'Бардык порталдар'}<i>{items.filter(i=>!h||i.host===h).length}</i></button>)}</div>
      <div className="sources">
        {error&&<p role="alert">Сервер жооп бербей жатат. Акыркы сакталган жарыялар көрсөтүлөт.</p>}
        {hosts.map(h=>{
          const s=data?.sources[h]
          return s&&<small key={h} className={s.error?'warn':''}>{h} · {s.error?'Маалымат толук жаңырган жок. ':''}{s.updated?'жаңыланды '+new Date(s.updated).toLocaleString('ru-RU',zone):''}</small>
        })}
      </div>
      {!error&&(!data||data.busy)&&<div className="state"><span className="spinner"/>Жарыялар текшерилүүдө…</div>}
      {data&&!rows.length&&(!data.busy||todayCount>0)&&<div className="state" style={{flexDirection:'column',textAlign:'center'}}>
        {todayCount>0?<><span>Бүгүн {todayCount} тендер бар. Тандалган чыпкаларга туура келгени жок.</span>
          <button className="more" onClick={()=>{setHost('');setQuery('');applyMinimum(0);setPeriod('today')}}>Бүгүнкү {todayCount} тендерди көрсөтүү</button></>:
          <><span>Бүгүнкү тендерлер азырынча жүктөлө элек.</span>
            {data.items.length>0&&<button className="more" onClick={()=>{setHost('');setQuery('');applyMinimum(0);setPeriod('all')}}>Сакталган тендерлерди көрсөтүү</button>}</>}
      </div>}
      <div className="list">
      {rows.slice(0,limit).map((i,n)=>{
        const l=left(i.deadline)
        return <article className={'orderRow '+l.level+(fresh[i.url]?' fresh':'')} style={{'--n':Math.min(n,12)}} key={i.url}>
          <div className="main">
            <small>{fresh[i.url]&&<em className="newTag">ЖАҢЫ</em>}<b>{i.host.replace('zakupki.','')}</b><span className="rowNumber">№ {i.number}<CopyNumber number={i.number}/></span><span>· {i.published}</span></small>
            <h2><a className="rowLink" onClick={e=>{if(!e.ctrlKey&&!e.metaKey){e.preventDefault();select(i)}}} href={i.url} target="_blank" rel="noopener noreferrer">{i.title}</a></h2><p>{i.buyer}</p>
          </div>
          <div className="side">
            <strong>{i.amount}<em>сом</em></strong>
            <span className={'due '+l.level}><Clock size={14}/>{l.text}</span>
            <small>до {i.deadline}</small>
            <span className="go"><ArrowUpRight size={22}/></span>
          </div>
        </article>})}
      </div>
      {rows.length>limit&&<button className="more" onClick={()=>setLimit(limit+40)}>Дагы көрсөтүү · {rows.length-limit}</button>}
    </div>
    <MobileNav period={period} choose={v=>{setPeriod(v);setLimit(40)}}/>
  </div>
}

function Detail({item,close}){
  const ref=React.useRef(null)
  const [data,setData]=useState(null)
  const [attempt,retry]=useState(0)
  useEffect(()=>{ref.current.showModal()},[])
  useEffect(()=>{
    const controller=new AbortController()
    setData(null)
    fetch('/api/detail?number='+encodeURIComponent(item.number)+'&host='+item.host,{signal:controller.signal})
      .then(r=>r.json()).then(d=>setData(d.blocks?d:false))
      .catch(()=>{if(!controller.signal.aborted)setData(false)})
    return ()=>controller.abort()
  },[item,attempt])
  const l=left(item.deadline)
  return <dialog className="detail" ref={ref} onClose={close} onClick={e=>{if(e.target===ref.current)ref.current.close()}} aria-label="Тендер жөнүндө маалымат">
    <header>
      <span className="dHost"><b>{item.host.replace('zakupki.','')}</b><i>№ {item.number}</i></span>
      <div><a className="portal" href={item.url} target="_blank" rel="noreferrer">Порталда ачуу <ExternalLink size={16}/></a>
      <button onClick={()=>ref.current.close()} aria-label="Жабуу"><X size={26} strokeWidth={2.4}/></button></div>
    </header>
    <div className="dHero">
      <h2>{item.title}</h2>
      <p><Building2 size={18}/>{item.buyer}</p>
      <div className="bigs">
        <div><small><Wallet size={15}/>Сумма</small><strong>{item.amount}<em> сом</em></strong></div>
        <div className={'due '+l.level}><small><Clock size={15}/>Акыркы мөөнөт · {item.deadline}</small><strong>{l.text}</strong></div>
        <div><small><CalendarClock size={15}/>Жарыяланды</small><strong>{item.published}</strong></div>
      </div>
    </div>
    <div className="dBody">
      <aside>
        <Calculator items={[item]} initial={item.number}/>
        <h3>Документтер</h3>
        {data===null&&<div className="state"><span className="spinner"/>Жүктөлүүдө…</div>}
        {data&&!data.docs?.length&&<p className="none">Документ жок</p>}
        {data?.docs?.length>0&&<div className="docs">{data.docs.map(([url,name])=><a key={url} href={url} target="_blank" rel="noreferrer"><FileText size={20}/><span>{name}</span><ArrowUpRight size={16}/></a>)}</div>}
        <a className="openBig waShare" href={'https://wa.me/?text='+encodeURIComponent(['№ '+item.number,item.title,item.amount+' сом','Акыркы мөөнөт · '+item.deadline,item.url].join('\n'))} target="_blank" rel="noreferrer">WhatsApp аркылуу бөлүшүү <ArrowUpRight size={18}/></a>
        <a className="openBig" href={item.url} target="_blank" rel="noreferrer">Порталдан толук көрүү <ArrowUpRight size={18}/></a>
      </aside>
      <div className="dInfo">
        {data===null&&<div className="state"><span className="spinner"/>Толук маалымат жүктөлүүдө…</div>}
        {data===false&&<div role="alert">Порталдан толук маалымат алынган жок. <button onClick={()=>retry(attempt+1)}>Кайра аракет кылуу</button></div>}
        {data?.blocks&&<div className="grid">
          {data.blocks.map((b,i)=>b.heading?<h3 key={i}>{b.heading}</h3>:b.cells?
            b.lot!=null?<Lot key={i} host={item.host} number={item.number} index={b.lot} cells={b.cells}/>:<section key={i}>{b.cells.map((c,j)=><div key={j}>{c}</div>)}</section>:
            <div className={'field'+(b.value.length>60?' wide':'')} key={i}><small>{b.label}</small><span>{b.value}{b.value===item.number&&<CopyNumber number={item.number}/>}</span></div>)}
        </div>}
      </div>
    </div>
  </dialog>
}

function Lot({host,number,index,cells}){
  const [open,setOpen]=useState(false)
  const [result,setResult]=useState(null)
  const [attempt,retry]=useState(0)
  useEffect(()=>{
    if(!open||result)return
    const controller=new AbortController()
    fetch('/api/detail?'+new URLSearchParams({host,number,lot:index}),{signal:controller.signal})
      .then(r=>r.json()).then(d=>setResult(d.rows?d:false))
      .catch(()=>{if(!controller.signal.aborted)setResult(false)})
    return ()=>controller.abort()
  },[open,attempt,number,index])
  return <article className="lotBody lotPanel">
    <button type="button" aria-expanded={open} onClick={()=>setOpen(!open)}>
      {cells.map((cell,i)=><span key={i}>{cell}</span>)}
      <span className="lotArrow" aria-hidden="true"><ChevronRight size={22} strokeWidth={2.6}/></span>
    </button>
    <div className="lotReveal" inert={!open}><div>
      {result===null&&<p>Лот жүктөлүүдө…</p>}
      {result===false&&<p>Лот ачылган жок. <button onClick={()=>{setResult(null);retry(attempt+1)}}>Кайра аракет кылуу</button></p>}
      {result?.notes?.map((n,i)=><p key={i}>{n}</p>)}
      {result?.rows?.map((row,i)=><dl key={i}>{row.map(([name,value],j)=><React.Fragment key={j}><dt>{name}</dt><dd>{result.docs.some(([,n])=>n===value)?<a href={result.docs.find(([,n])=>n===value)[0]} target="_blank" rel="noreferrer">{value} <ArrowUpRight size={16}/></a>:value}</dd></React.Fragment>)}</dl>)}
      {result?.docs?.filter(([,n])=>!result.rows.some(row=>row.some(([,v])=>v===n))).map(([url,name])=><a key={url} href={url} target="_blank" rel="noreferrer">{name} <ArrowUpRight size={16}/></a>)}
      {result&&!result.rows.length&&!result.docs.length&&<p>Порталда бул лоттун товарлар тизмеси көрсөтүлгөн эмес.</p>}
    </div></div>
  </article>
}









