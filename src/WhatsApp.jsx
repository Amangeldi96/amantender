import React,{useState,useRef,useEffect} from 'react'
import {MessageCircle,X} from 'lucide-react'
export default function WhatsApp(){
  const dialog=useRef(null)
  const [open,show]=useState(location.hash==='#whatsapp')
  const [state,set]=useState({})
  const [mode,choose]=useState('group')
  const [groups,list]=useState(null)
  const [group,pick]=useState('')
  const [phone,input]=useState('+996')
  const [error,warn]=useState('')
  const [busy,wait]=useState(false)
  async function call(action){
    if(action!=='status'){wait(true);warn('')}
    try{
      const r=await fetch('/api/wa',{method:'POST',headers:{'X-Tender':'1','Content-Type':'application/json'},body:JSON.stringify({action,...(mode==='group'?{group}:{phone:phone.replace(/\D/g,'')})})})
      if(!r.ok)throw Error()
      const data=await r.json()
      if(action==='groups'){list(data.groups);pick('');return}
      if(data.status!=='ready'||data.enabled){list(null);pick('')}
      set(data)
      warn(old=>old.startsWith('Сервер')?'':old)
    }catch{warn(action==='groups'||(action==='enable'&&mode==='group')?'Топту текшерүү мүмкүн болбоду. Тизмени жаңыртыңыз.':action==='enable'?'Алуучунун WhatsApp номерин текшериңиз.':'Сервер менен байланыш жок. Кайра текшерилүүдө…')}
    finally{if(action!=='status')wait(false)}
  }
  useEffect(()=>{
    if(!open)return
    if(!dialog.current.open)dialog.current.showModal()
    if(location.port!=='4186'||busy)return
    call('status')
    const timer=setInterval(()=>call('status'),3000)
    return ()=>clearInterval(timer)
  },[open,busy])
  return <>
    <button className="bell" aria-label="WhatsApp" onClick={()=>show(true)}><MessageCircle size={17}/> WhatsApp</button>
    <dialog className="waBox" ref={dialog} onClose={()=>{show(false);set({});list(null);pick('')}}>
      <button className="waClose" aria-label="Жабуу" onClick={()=>dialog.current.close()}><X/></button>
      <h2>WhatsApp</h2>
      {location.port!=='4186'?<a href="http://localhost:4186/#whatsapp">Жергиликтүү серверден ачуу ↗</a>:<>
      <p>400 000 сомдон жогору жаңы товарлар гана. Мурунку жарыялар жөнөтүлбөйт.</p>
      {state.status==='idle'&&<button onClick={()=>call('connect')}>QR-код чыгаруу</button>}
      {state.status==='starting'&&<p>WhatsApp ачылууда…</p>}
      {state.qr&&<><p>Биринчи телефондон WhatsApp → Байланышкан түзмөктөр → Түзмөктү байланыштыруу бөлүмүн ачып, кодду сканерлеңиз.</p><img src={state.qr} alt="WhatsApp QR"/> </>}
      {state.status==='ready'&&!state.enabled&&<form onSubmit={e=>{e.preventDefault();call('enable')}}>
        <label>Кайда жөнөтүлөт?
          <select value={mode} disabled={busy} onChange={e=>{choose(e.target.value);pick('');warn('')}}>
            <option value="group">WhatsApp тобуна</option><option value="phone">Жеке номерге</option>
          </select>
        </label>
        {mode==='group'?<>
          <button type="button" disabled={busy} onClick={()=>call('groups')}>{busy?'Күтө туруңуз…':groups?'Тизмени жаңыртуу':'Топторду көрсөтүү'}</button>
          {groups?.length>0&&<select aria-label="Алуучу топ" required value={group} onChange={e=>pick(e.target.value)}>
            <option value="">Топту тандаңыз</option>
            {groups.map(g=><option key={g.id} value={g.id}>{g.name} · {g.id.slice(-9,-5)}</option>)}
          </select>}
          {groups?.length===0&&<p>Жазууга жеткиликтүү топ табылган жок.</p>}
          {group&&<p>Жаңы тендерлерди «{groups.find(g=>g.id===group)?.name}» тобунун бардык мүчөлөрү көрөт.</p>}
        </>:<label>Экинчи WhatsApp номери<input type="tel" required value={phone} onChange={e=>input(e.target.value)}/></label>}
        <button disabled={busy||(mode==='group'&&!group)}>Билдирүүлөрдү иштетүү</button>      </form>}
      {state.enabled&&<><p>Алуучу · {state.groupName||'+'+state.phone}</p><button onClick={()=>call('stop')}>Жөнөтүүнү токтотуу</button></>}
      {state.last&&<p>Акыркы билдирүү №{state.last}</p>}
      {state.status==='ready'&&<button onClick={()=>call('logout')}>Аккаунттан чыгуу</button>}
      <p role="alert">{error||state.error}</p>
      <small>Расмий эмес байланыш. WhatsApp аккаунтту чектеши мүмкүн. Сервер иштеп турушу керек.</small>
      </>}
    </dialog>
  </>
}


