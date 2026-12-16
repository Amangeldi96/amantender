import React,{useRef,useState} from 'react'
import {Database,X} from 'lucide-react'
import {draft} from './base.mjs'
import './base.css'

const labels={number:'Тендер номери',org:'Уюм',person:'Аткаруучу',company:'Компания',name:'Лот жана товар',sum:'Суммасы (сом)',date:'Ачуу күнү',gopp:'ГОПП',goik:'ГОИК'}
export default function TenderBase(){
  const ref=useRef(),request=useRef()
  const [id,setId]=useState(''),[data,setData]=useState(),[form,setForm]=useState(),[msg,status]=useState(''),[busy,lock]=useState(false)
  async function lookup(value){
    request.current?.abort()
    const number=value.match(/(?<!\d)\d{12,16}(?!\d)/)?.[0]||value.trim()
    setId(number);setData(null);status('')
    if(!/^\d{12,16}$/.test(number))return
    const ctrl=request.current=new AbortController()
    status('Эки порталдан издөө жүрүп жатат…')
    for(const host of ['zakupki.gov.kg','zakupki.okmot.kg']){
      try{
        const r=await fetch('/api/detail?'+new URLSearchParams({host,number}),{signal:AbortSignal.any([ctrl.signal,AbortSignal.timeout(45000)])})
        const {blocks}=await r.json()
        if(ctrl.signal.aborted)return
        if(!r.ok||!blocks?.some(b=>b.value===number))continue
        const result=draft(blocks,number)
        setData(result);setForm({...result.lots[0],person:'',company:''});status('');return
      }catch{if(ctrl.signal.aborted)return}
    }
    status('Номер табылган жок же портал жооп берген жок.')
  }
  async function open(e){
    e.preventDefault();lock(true);status('TenderFlow ачылууда. Керек болсо жаңы терезеден аккаунтуңузга кириңиз.')
    try{
      const res=await fetch('/api/base-fill',{method:'POST',headers:{'Content-Type':'application/json','X-Tender':'1'},body:JSON.stringify(form)})
      if(!res.ok)throw Error()
      status('Форма толтурулду. Жаңы терезеден текшерип, «Кошуу» баскычын басыңыз.')
    }catch{status('Форманы толук ачуу мүмкүн болгон жок. Сайтка киргениңизди текшерип, кайра аракет кылыңыз.')}
    finally{lock(false)}
  }
  return <><button onClick={()=>ref.current.showModal()}><Database/>Тендер база</button>
  <dialog className="baseDlg" ref={ref}>
    <button aria-label="Жабуу" onClick={()=>ref.current.close()}><X size={18}/></button>
    <small>AI TENDER  /  TENDERFLOW</small><h2>Тендер кошуу</h2>
    <label>Тендер номери же порталдан көчүрүлгөн текст<input disabled={busy} autoFocus value={id} onChange={e=>lookup(e.target.value)} placeholder="Мисалы, 26121631081591"/></label>
    {data&&<form onSubmit={open}>
      {data.lots.length>1&&<label>Лотту тандаңыз<select disabled={busy} onChange={e=>setForm({...form,...data.lots[e.target.value]})}>{data.lots.map((l,i)=><option key={i} value={i}>{l.name}</option>)}</select></label>}
      {Object.keys(labels).slice(1).map(k=><label key={k}>{labels[k]}<input disabled={busy} required={!['gopp','goik'].includes(k)} type={k==='date'?'date':'text'} value={form[k]} onChange={e=>setForm({...form,[k]:e.target.value})}/></label>)}
      <p>{!data.opening&&'Ачуу күнүн текшериңиз. Сунуш берүү мөөнөтү колдонулду. '}Кепилдиктер лоттун баштапкы суммасынан эсептелди. Келишимдин баасы башка болсо, ГОИКти оңдоңуз.</p>
      <button disabled={busy}>Сайттагы форманы толтуруу ↗</button>
    </form>}
    <p role="status">{msg}</p>
  </dialog></>
}
