import {cloudUrl,panel} from './cloud'
import GroupPicker from './GroupPicker'
import ExtraGroups from './ExtraGroups'
import SecondGroup from './SecondGroup'
import React,{useState,useRef,useEffect} from 'react'
import {MessageCircle,X,Users,User} from 'lucide-react'
export default function WhatsApp(){
  const mobile=navigator.userAgentData?.mobile||/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)||(navigator.maxTouchPoints>1&&/Macintosh/.test(navigator.userAgent))||window.matchMedia('(max-width: 760px) and (pointer: coarse)').matches
  const local=document.documentElement.dataset.cloud==='true'||location.port==='4186'&&['localhost','127.0.0.1','[::1]'].includes(location.hostname)
  const [byPhone,switchMode]=useState(location.hash==='#whatsapp-phone')
  const [sender,editSender]=useState('+996')
  const dialog=useRef(null)
  const [open,show]=useState(['#whatsapp','#whatsapp-phone'].includes(location.hash))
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
      const r=await fetch('/api/wa',{method:'POST',headers:{'X-Tender':'1','Content-Type':'application/json'},body:JSON.stringify({action,senderPhone:action==='pair'?sender.replace(/\D/g,''):undefined,...(mode==='group'?{group}:{phone:phone.replace(/\D/g,'')})})})
      if(r.status===429){warn('Бир мүнөттөн кийин кайра аракет кылыңыз.');return}
      if(!r.ok)throw Error()
      const data=await r.json()
      if(action==='groups'){list(data.groups.filter(g=>g.id!==state.second?.group&&!Object.values(state.additional||{}).some(x=>x.group===g.id)));pick('');return}
      if(data.status!=='ready'||data.enabled){list(null);pick('')}
      set(data)
      warn(old=>old.startsWith('Сервер')?'':old)
    }catch{warn(action==='pair'?'Код алынган жок. Номерди өлкө коду менен текшериңиз же QR-кодду колдонуңуз.':action==='groups'||(action==='enable'&&mode==='group')?'Топту текшерүү мүмкүн болбоду. Тизмени жаңыртыңыз.':action==='enable'?'Алуучунун WhatsApp номерин текшериңиз.':'Сервер менен байланыш жок. Кайра текшерилүүдө…')}
    finally{if(action!=='status')wait(false)}
  }
  useEffect(()=>{
    if(!open)return
    if(!dialog.current.open)dialog.current.showModal()
    if(!local||busy)return
    call('status')
    const timer=setInterval(()=>call('status'),3000)
    return ()=>clearInterval(timer)
  },[open,busy])
  return <>
    <button className="bell waBtn" aria-label="WhatsApp" onClick={()=>show(true)}><MessageCircle size={17}/> WhatsApp</button>
    <dialog className="waBox" ref={dialog} onClose={()=>{show(false);set({});list(null);pick('')}}>
      <button className="waClose" aria-label="Жабуу" onClick={()=>dialog.current.close()}><X/></button>
      <h2>WhatsApp</h2>
      {!local&&cloudUrl?<>
        <p>WhatsApp байланышы серверде күнү-түнү иштейт. Компьютерди күйгүзүүнүн кереги жок.</p>
        <div className="waMethods">
          <a href={panel('whatsapp-phone')} target="_blank" rel="noreferrer">Телефон номери</a>
          <a href={panel('whatsapp')} target="_blank" rel="noreferrer">QR-код</a>
        </div>
        <small>Башкаруу барагы сырсөз менен корголгон. Телефондон кирсеңиз, «Телефон номери» ыңгайлуу.</small>
      </>:!local&&mobile?<div className="waGuide">
        <h3>Телефонго — Telegram</h3>
        <p>Жаңы тендерлерди алуу үчүн ботту ачып, Start басыңыз. Компьютер өчүк болсо да иштейт.</p>
        <a className="waTelegram" href="https://t.me/TenderAiKg_bot" target="_blank" rel="noreferrer">Telegram ботту ачуу</a>
        <h3>WhatsApp — компьютер аркылуу</h3>
        <p>Туташтырууну TenderParser иштеп турган компьютерден баштаңыз.</p>
        <ol>
          <li>Компьютерде amantender.vercel.app сайтын ачып, <strong>WhatsApp → QR-код</strong> тандаңыз.</li>
          <li>Телефондо WhatsApp → Байланышкан түзмөктөр → Түзмөктү байланыштыруу бөлүмүнөн компьютердеги кодду сканерлеңиз.</li>
          <li>Компьютерден топту же алуучунун номерин тандап, «Билдирүүлөрдү иштетүү» басыңыз.</li>
        </ol>
        <p>QR-кодду колдоно албасаңыз, компьютерден «Телефон номери» дегенди тандаңыз.</p>
        <small>Бир тендерди кол менен бөлүшүү үчүн аны ачып, «WhatsApp аркылуу бөлүшүү» басыңыз.</small>
      </div>:!local?<>
        <p>WhatsApp байланышы ушул компьютердеги TenderParser серверинде иштейт. Туташуу ыкмасын тандаңыз.</p>
        <div className="waMethods">
          <a href={panel('whatsapp-phone')} target="_blank" rel="noreferrer">Телефон номери</a>
          <a href={panel('whatsapp')} target="_blank" rel="noreferrer">QR-код</a>
        </div>
        <small>Сервер иштеп турган компьютерден ачыңыз. Номер жана туташуу коду жалпы сайтка жөнөтүлбөйт.</small>
      </>:<>
      <p>Ар бир топтун өзүнчө шарттары бар. Мурунку жарыялар жөнөтүлбөйт.</p>
      {state.status!=='ready'&&<div className="waMethods">
        <button disabled={busy} aria-pressed={byPhone||state.status==='code'} onClick={()=>switchMode(true)}>Телефон номери</button>
        <button disabled={busy} aria-pressed={!byPhone&&state.status!=='code'} onClick={()=>{switchMode(false);warn('');if(state.status==='code')call('cancelPair')}}>QR-код</button>
      </div>}
      {state.status==='idle'&&<button disabled={busy} onClick={()=>call('connect')}>Туташтырууну баштоо</button>}
      {state.status==='starting'&&<p>WhatsApp ачылууда…</p>}
      {state.status==='code'?<>
        <p>Телефондон WhatsApp → Байланышкан түзмөктөр → Түзмөктү байланыштыруу → Телефон номери аркылуу байланыштыруу бөлүмүнө ушул кодду киргизиңиз.</p>
        <output className="waCode">{state.code}</output>
        <p>Кодду эч кимге бербеңиз. Бул SMS эмес.</p>
        <button disabled={busy} onClick={()=>{switchMode(true);call('cancelPair')}}>Номерди өзгөртүү</button>
      </>:state.status==='qr'&&(byPhone?<form onSubmit={e=>{e.preventDefault();call('pair')}}>
        <label>Жөнөтүүчү WhatsApp номери<input type="tel" autoComplete="tel" required value={sender} onChange={e=>editSender(e.target.value)}/></label>
        <button disabled={busy||!/^[1-9]\d{7,14}$/.test(sender.replace(/\D/g,''))}>{busy?'Күтө туруңуз…':'Код алуу'}</button>
        <p>Өз номериңизди өлкө коду менен жазыңыз. Код ушул терезеде чыгат.</p>
      </form>:<><p>WhatsApp → Байланышкан түзмөктөр → Түзмөктү байланыштыруу бөлүмүнөн сканерлеңиз.</p><img src={state.qr} alt="WhatsApp QR"/></>)}
      {state.status==='ready'&&<h3>1-топ же жеке номер</h3>}
      {state.status==='ready'&&!state.enabled&&<form onSubmit={e=>{e.preventDefault();call('enable')}}>
        <p className="waLabel">Кайда жөнөтүлөт?</p>
        <div className="waSeg" role="group">
          {[['group','WhatsApp тобуна',Users],['phone','Жеке номерге',User]].map(([v,t,I])=><button type="button" key={v} disabled={busy} aria-pressed={mode===v} onClick={()=>{choose(v);pick('');warn('')}}><I size={16}/>{t}</button>)}
        </div>
        {mode==='group'?<>
          <button type="button" className="waGhost" disabled={busy} onClick={()=>{call('groups')}}>{busy?'Күтө туруңуз…':groups?'Тизмени жаңыртуу':'Топторду көрсөтүү'}</button>
          {groups?.length>0&&<GroupPicker groups={groups} group={group} pick={pick} label="Алуучу топ"/>}
          {groups?.length===0&&<p>Жазууга жеткиликтүү топ табылган жок.</p>}
          {group&&<p>Жаңы тендерлерди «{groups.find(g=>g.id===group)?.name}» тобунун бардык мүчөлөрү көрөт.</p>}
        </>:<label>Экинчи WhatsApp номери<input type="tel" required value={phone} onChange={e=>input(e.target.value)}/></label>}
        <button className="waMain" disabled={busy||(mode==='group'&&!group)}>Билдирүүлөрдү иштетүү</button>      </form>}
      {state.enabled&&<><p>Алуучу · {state.groupName||'+'+state.phone}</p><button onClick={()=>call('stop')}>Жөнөтүүнү токтотуу</button></>}
      {state.last&&<p>Акыркы билдирүү №{state.last}</p>}
      {state.status==='ready'&&<><SecondGroup state={state} refresh={set}/><ExtraGroups state={state} refresh={set}/></>}
      {state.status==='ready'&&<button className="waGhost" onClick={()=>call('logout')}>Аккаунттан чыгуу</button>}
      <p role="alert">{error||state.error}</p>
      <small>Расмий эмес байланыш. WhatsApp аккаунтту чектеши мүмкүн. Сервер иштеп турушу керек.</small>
      </>}
    </dialog>
  </>
}







