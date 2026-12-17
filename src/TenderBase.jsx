import {saveTender} from './tenderStore.mjs'
import React,{useEffect,useRef,useState} from 'react'
import {Database,X,FilePlus2,Search,ClipboardPaste,CheckCircle2,ArrowUpRight,Loader2,Info,ShieldCheck,Plus} from 'lucide-react'
import {draft} from './base.mjs'
import './base.css'

const owner=import.meta.env.VITE_TENDER_OWNER
const labels={number:'Тендер номери',org:'Уюм',person:'Аткаруучу',company:'Компания',name:'Лот жана товар',sum:'Суммасы (сом)',date:'Ачуу күнү',gopp:'ГОПП',goik:'ГОИК'}
export default function TenderBase(){
  const [saved,setSaved]=useState(false),[lot,setLot]=useState(0)
  const ref=useRef(),request=useRef()
  const [id,setId]=useState(''),[data,setData]=useState(),[form,setForm]=useState(),[msg,status]=useState(''),[busy,lock]=useState(false)
  const numberInput=useRef(null)
  useEffect(()=>{
    if(saved&&!busy&&ref.current?.open)numberInput.current?.focus()
  },[saved,busy])
  const [searching,setSearching]=useState(false)
  async function pasteNumber(){
    try{
      const value=await navigator.clipboard.readText()
      const number=value.match(/(?<!\d)\d{12,16}(?!\d)/)?.[0]
      if(number)return lookup(number)
    }catch{}
    numberInput.current.focus()
    if(!id){setSaved(false);status('Номерди көчүрүп, талаага чаптаңыз.')}
  }
  async function lookup(value){
    request.current?.abort();setSearching(false)
    const number=value.match(/(?<!\d)\d{12,16}(?!\d)/)?.[0]||value.trim()
    setSaved(false);setLot(0);setId(number);setData(null);status('')
    if(!/^\d{12,16}$/.test(number))return
    const ctrl=request.current=new AbortController()
    setSearching(true);status('Тендер изделүүдө…')
    for(const host of ['zakupki.gov.kg','zakupki.okmot.kg']){
      try{
        const r=await fetch('/api/detail?'+new URLSearchParams({host,number}),{signal:AbortSignal.any([ctrl.signal,AbortSignal.timeout(45000)])})
        const {blocks}=await r.json()
        if(ctrl.signal.aborted)return
        if(!r.ok||!blocks?.some(b=>b.value===number))continue
        const result=draft(blocks,number)
        setSearching(false);setData(result);setForm({...result.lots[0],person:'',company:''});status('');return
      }catch{if(ctrl.signal.aborted)return}
    }
    setSearching(false);status('Номер табылган жок же портал жооп берген жок.')
  }
  async function open(e){
    e.preventDefault()
    if(busy||saved)return
    lock(true);status('Аккаунт текшерилип, тендер сакталууда…')
    const input=e.currentTarget.elements.namedItem('password')
    try{
      await saveTender(form,data.lots[lot].name,owner,input.value,import.meta.env.VITE_TENDER_WEB_KEY)
      setId('');setData(null);setForm(undefined);setLot(0)
      setSaved(true);status('Тендер базага кошулду.')
    }catch(err){
      status(err instanceof TypeError||err.name==='TimeoutError'?'Байланыш үзүлдү. Сакталганын базадан текшериңиз.':err.message)
    }finally{input.value='';lock(false)}
  }
  return <><button onClick={()=>{ref.current.showModal();numberInput.current?.focus()}}><Database/>Тендер база</button>
  <dialog className="baseDlg" aria-labelledby="base-title" ref={ref} onClose={()=>{const input=ref.current.querySelector("input[type=password]");if(input)input.value=""}}>
    <div className="baseHead">
      <span><FilePlus2 size={24}/></span>
      <div><small>AI TENDER  /  TENDERFLOW</small><h2 id="base-title">Тендер кошуу</h2></div>
      <button aria-label="Жабуу" onClick={()=>ref.current.close()}><X size={19}/></button>
    </div>
    <label htmlFor="base-number">Тендер номери</label>
    <div className="baseSearch">
      {searching?<Loader2 className="baseSpin" size={20}/>:<Search size={20}/>}
      <input id="base-number" disabled={busy} ref={numberInput} autoFocus inputMode="numeric" autoComplete="off" value={id} onChange={e=>lookup(e.target.value)} placeholder="Мисалы, 261217638752098"/>
      {id?<button disabled={busy} aria-label="Тазалоо" onClick={()=>{lookup('');numberInput.current.focus()}}><X size={17}/></button>
      :<button aria-label="Чаптоо" onClick={pasteNumber}><ClipboardPaste size={16}/><span>Чаптоо</span></button>}
    </div>
    {!data&&!msg&&<p className="baseHint">Номерди жазыңыз же порталдан көчүргөн текстти чаптаңыз. Тендер автоматтык түрдө изделет.</p>}
    {data&&<form onSubmit={open}>
      {data.lots.length>1&&<label>Лотту тандаңыз<select disabled={busy} value={lot} onChange={e=>{setLot(+e.target.value);setSaved(false);status("");setForm({...form,...data.lots[e.target.value]})}}>{data.lots.map((l,i)=><option key={i} value={i}>{l.name}</option>)}</select></label>}
      {Object.keys(labels).slice(1).map(k=><label key={k} className={k==="name"||k==="org"?"baseWide":""}>{labels[k]}<input disabled={busy} required={!['gopp','goik'].includes(k)} placeholder={({person:'Аты-жөнү',company:'Компаниянын аталышы',gopp:'Милдеттүү эмес',goik:'Милдеттүү эмес'})[k]} type={k==='date'?'date':'text'} value={form[k]} onChange={e=>setForm({...form,[k]:e.target.value})}/></label>)}
      <p><Info size={17}/><span>{!data.opening&&'Ачуу күнүн текшериңиз. Сунуш берүү мөөнөтү колдонулду. '}Кепилдиктер лоттун баштапкы суммасынан эсептелди. Келишимдин баасы башка болсо, ГОИКти оңдоңуз.</span></p>
        <label>Тендердин ээси<input autoComplete="username" readOnly value={owner||''}/></label>
        <label>TenderFlow сырсөзү<input required name="password" placeholder="Сырсөздү киргизиңиз" type="password" autoComplete="current-password" disabled={busy}/></label>
        <p><ShieldCheck size={18}/><span>Бул орток база. Тендерди башка катталган колдонуучулар да көрө алышат. Сырсөз түз Firebase кызматына берилет.</span></p>
        <button disabled={busy||!owner}>{busy?<Loader2 size={18} className="baseSpin"/>:<Plus size={18}/>}{busy?'Сакталууда…':'Базага кошуу'}</button>
    </form>}
    {msg&&<div role="status" className={'baseNote '+(saved?'done':busy||searching?'pending':'issue')}>
      {saved?<CheckCircle2 size={20}/>:<Info size={18}/>}<span>{msg}</span>
      {saved&&<a href="https://tenderkg.vercel.app/" target="_blank" rel="noreferrer">Базаны ачуу <ArrowUpRight size={16}/></a>}
    </div>}
  </dialog></>
}
