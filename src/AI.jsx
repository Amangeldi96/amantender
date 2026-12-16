import {cloudUrl,panel} from './cloud'
import React,{useState,useRef,useEffect} from 'react'
import {Sparkles,X,Plus,Building2,Ban,Star,Send,RotateCcw,Wallet} from 'lucide-react'
export default function AI(){
  const local=document.documentElement.dataset.cloud==='true'||location.port==='4186'&&['localhost','127.0.0.1','[::1]'].includes(location.hostname)
  const mobile=/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)||window.matchMedia('(max-width: 760px) and (pointer: coarse)').matches
  const dialog=useRef(null)
  const [open,show]=useState(location.hash==='#ai')
  const [state,set]=useState(null)
  const [org,setOrg]=useState('')
  const [cat,setCat]=useState('')
  const [error,warn]=useState('')
  const [busy,wait]=useState(false)
  const [min,setMin]=useState('')
  const [max,setMax]=useState('')
  const som=n=>Number(n).toLocaleString('ru-RU')
  const badRange=min!==''&&max!==''&&Number(max)<Number(min)
  async function call(action,value){
    wait(true);warn('')
    try{
      const r=await fetch('/api/ai',{method:'POST',headers:{'X-Tender':'1','Content-Type':'application/json'},body:JSON.stringify({action,value})})
      if(!r.ok)throw Error()
      set(await r.json());return true
    }catch{warn(action==='status'?'Сервер менен байланыш жок.':'Сакталган жок. Кайра аракет кылыңыз.');return false}
    finally{wait(false)}
  }
  useEffect(()=>{
    if(!open)return
    if(!dialog.current.open)dialog.current.showModal()
    if(local)call('status')
  },[open])
  useEffect(()=>{
    if(!state)return
    setMin(String(state.minAmount));setMax(state.maxAmount===null?'':String(state.maxAmount))
  },[state?.minAmount,state?.maxAmount])
  return <>
    <button className="bell aiBtn" aria-label="ИИ жардамчы" onClick={()=>show(true)}><Sparkles size={16}/> ИИ</button>
    <dialog className="waBox aiBox" ref={dialog} onClose={()=>{show(false);warn('')}}>
      <button className="waClose" aria-label="Жабуу" onClick={()=>dialog.current.close()}><X/></button>
      <h2><Sparkles size={22}/> ИИ жардамчы</h2>
      {!local?<>
        <p>{cloudUrl?'ИИ жардамчы серверде күнү-түнү иштейт. Башкаруу барагы сырсөз менен корголгон.':'ИИ жардамчы ушул компьютердеги TenderParser серверинде иштейт.'}</p>
        {mobile&&!cloudUrl?<p>Жөндөөлөрдү өзгөртүү үчүн сайтты ошол компьютерден ачыңыз.</p>:<div className="waMethods"><a href={panel('ai')} target="_blank" rel="noreferrer">{cloudUrl?'Башкарууну ачуу':'Компьютерден ачуу'}</a></div>}
      </>:<>
      <p>WhatsApp'ка жөнөтүүдөн мурун ИИ ар бир тендердин товарын текшерет. Тандалган уюмдардын тендерлери биринчи жөнөтүлөт. Төмөнкү товарлар эч качан топко жөнөтүлбөйт.</p>
      {state&&<div className={'aiStatus'+(state.hasKey&&!state.error?' ok':'')}>
        {state.hasKey?(state.error?'ИИ ката берди: '+state.error:'ИИ иштеп турат · '+state.model):'OpenAI ачкычы табылган жок. .env файлын текшериңиз.'}
      </div>}

      <p className="waLabel"><Wallet size={14}/> Баа чеги (сом)</p>
      <form className="aiRange" onSubmit={e=>{e.preventDefault();call('setRange',{min:Number(min||0),max:max===''?null:Number(max)})}}>
        <label>Минимум<input type="number" inputMode="numeric" min="0" max="1000000000000" step="any" placeholder="0" value={min} onChange={e=>setMin(e.target.value)}/></label>
        <label>Максимум<input type="number" inputMode="numeric" min="0" max="1000000000000" step="any" placeholder="Чексиз" value={max} onChange={e=>setMax(e.target.value)}/></label>
        <button disabled={busy||!state||badRange}>Сактоо</button>
      </form>
      {state&&<p className="aiHint">{badRange?'Максимум минимумдан аз болбошу керек.':'Азыр топко '+som(state.minAmount)+' сомдон '+(state.maxAmount===null?'жогору, чексиз':som(state.maxAmount)+' сомго чейинки')+' тендерлер жөнөтүлөт.'}</p>}

      <p className="waLabel"><Star size={14}/> Тандалган уюмдар</p>
      <form className="aiAdd" onSubmit={async e=>{e.preventDefault();if(await call('addOrg',org))setOrg('')}}>
        <input placeholder="Уюмдун толук аты" value={org} maxLength={200} onChange={e=>setOrg(e.target.value)}/>
        <button disabled={busy||!org.trim()} aria-label="Кошуу"><Plus size={20}/></button>
      </form>
      <div className="aiList">
        {state?.orgs.map(o=><div key={o} className="aiItem"><span className="waAva"><Building2 size={16}/></span><span className="waName">{o}</span>
          <button type="button" aria-label="Өчүрүү" disabled={busy} onClick={()=>call('removeOrg',o)}><X size={16}/></button></div>)}
        {state&&!state.orgs.length&&<p className="waEmpty">Азырынча уюм кошула элек</p>}
      </div>

      <p className="waLabel"><Ban size={14}/> Жөнөтүлбөй турган товарлар</p>
      <div className="aiChips">
        {state?.exclude.map(c=><span key={c}>{c}<button type="button" aria-label="Өчүрүү" disabled={busy} onClick={()=>call('removeExclude',c)}><X size={13}/></button></span>)}
      </div>
      <form className="aiAdd" onSubmit={async e=>{e.preventDefault();if(await call('addExclude',cat))setCat('')}}>
        <input placeholder="Дагы категория кошуу, мисалы: Курулуш материалдары" value={cat} maxLength={120} onChange={e=>setCat(e.target.value)}/>
        <button disabled={busy||!cat.trim()} aria-label="Кошуу"><Plus size={20}/></button>
      </form>
      <button type="button" className="waGhost aiReset" disabled={busy} onClick={()=>call('resetExclude')}><RotateCcw size={14}/> Баштапкы тизме</button>

      {state?.log.length>0&&<>
        <p className="waLabel"><Send size={14}/> Акыркы чечимдер</p>
        <div className="aiLog">{state.log.map(l=><a key={l.url} href={l.url} target="_blank" rel="noreferrer" className={l.action}>
          <b>{l.action==='skip'?'Жөнөтүлгөн жок':l.action==='priority'?'⭐ Биринчи жөнөтүлдү':'Жөнөтүлдү'}</b>
          <span>{l.title}</span><small>{l.category||l.buyer}</small></a>)}</div>
      </>}
      <p role="alert">{error}</p>
      </>}
    </dialog>
  </>
}
