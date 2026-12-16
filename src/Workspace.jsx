import React,{useState,useRef,useEffect} from 'react'
import {FolderOpen,FilePlus2,X,Download,Trash2,Check,LockKeyhole,Plus,Building2,Files} from 'lucide-react'
import {local,download} from './local-store'
import './workspace.css'

const tabs=['Менин документтерим','Компаниям','Сунуштарым']
const stages=['Лоттор','Квалификация','Баалар жана ТЗ','Кепилдик','Жалпы шарттар','Сунуш']
const conditions=['Ишмердиктин түрү сатып алууга туура келет','Даярдоо иштерине катышкан консультанттар менен байланыш жок','Төлөө жөндөмдүүлүгү жана банкроттук боюнча талаптар','Акыркы үч жылдагы маалыматтардын тууралыгы','Товардын келип чыккан өлкөсү боюнча талаптар','Катышуучунун жана субподрядчылардын укуктуулугу']
const profileFields={name:'Компаниянын аталышы',inn:'ИНН',address:'Дареги',contact:'Байланыш',person:'Өкүл'}
const fmt=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:2})
const parse=s=>Number(String(s??'').replace(/\s/g,'').replace(',','.'))
const key=i=>i.host+'/'+i.number
function createDraft(item,data){
  const requirements=[]
  let qualification=false
  const lots=[]
  for(const b of data?.blocks||[]){
    if(b.heading)qualification=/квалификац|qualification|квалификация/i.test(b.heading)
    if(b.lot!=null)lots.push({name:b.cells.slice(0,2).join(' · '),details:b.cells.slice(2).join(' · ')})
    else if(qualification&&b.cells)requirements.push(b.cells.join(' · '))
  }
  return {id:key(item),item,lots,requirements,updated:Date.now()}
}
export default function Workspace({item,data}){
  const [open,show]=useState(null)
  return <>
    {item?<button disabled={data===null} className="prepareBid" onClick={()=>show(3)}>
      <FilePlus2 size={18}/>Сунуш даярдоо</button>:
      [FolderOpen,Building2,Files].map((Icon,i)=><button className="bell" key={i} onClick={()=>show(i)}><Icon size={18}/>{tabs[i]}</button>)}
    {open!==null&&<Panel item={item} data={data} initialTab={open} close={()=>show(null)}/>}
  </>
}

function Panel({item,data,initialTab,close}){
  const dialog=useRef(null)
  const [tab,go]=useState(initialTab)
  const [files,list]=useState([])
  const [drafts,setDrafts]=useState([])
  const [profile,setProfile]=useState({id:'company'})
  const [active,select]=useState(item?key(item):'')
  const [ready,setReady]=useState(false)
  const [error,warn]=useState('')
  const [pending,count]=useState(0)
  const [step,next]=useState(0)
  const draft=drafts.find(d=>d.id===active)
  useEffect(()=>{
    dialog.current.showModal()
    Promise.all(['files','drafts','profile'].map(t=>local(t,'getAll'))).then(([f,d,p])=>{
      list(f)
      if(p.length)setProfile(p[0])
      if(item&&!d.some(x=>x.id===key(item))){
        const initial=createDraft(item,data)
        d.unshift(initial)
        persist('drafts','put',initial)
      }
      setDrafts(d.sort((a,b)=>b.updated-a.updated))
      setReady(true)
    }).catch(()=>warn('Браузердин сактагычы ачылган жок. Сайтка маалымат сактоого уруксат бериңиз.'))
  },[])
  async function persist(table,op,value){
    count(n=>n+1)
    try{await local(table,op,value);return true}
    catch{warn('Өзгөртүү сакталган жок. Бош орунду жана браузердин уруксаттарын текшериңиз.');return false}
    finally{count(n=>n-1)}
  }
  function update(patch){
    const d={...draft,reviewed:false,...patch,updated:Date.now()}
    setDrafts(old=>old.map(x=>x.id===active?d:x))
    persist('drafts','put',d)
  }
  async function upload(e){
    const picks=Array.from(e.target.files)
    e.target.value=''
    for(const file of picks){
      const record={id:crypto.randomUUID(),file}
      if(await persist('files','put',record))list(old=>[record,...old])
    }
  }
  return <dialog ref={dialog} className="vault" aria-label="Сунуштар жана документтер" onClose={close}
    onCancel={e=>{if(pending)e.preventDefault()}} onClick={e=>e.stopPropagation()}>
    <div className="vTop"><strong><LockKeyhole size={17}/> Бул браузерде гана</strong>
      <small>{pending?'Сакталууда…':error?'Сактагычты текшериңиз':'Жергиликтүү сактагыч'}</small>
      <button disabled={!!pending} aria-label="Жабуу" onClick={()=>dialog.current.close()}><X size={18}/></button>
    </div>
    <nav>{[...tabs,...(draft?['Долбоор']:[])].map((name,i)=><button key={name} aria-pressed={tab===i} onClick={()=>go(i)}>{name}</button>)}</nav>
    {error&&<p role="alert">{error}</p>}
    {ready&&tab===0&&<>
      <h2>Менин документтерим · {files.length}</h2>
      <p>Файлдар серверге жөнөтүлбөйт. Браузердин сайт маалыматтарын тазаласаңыз, файлдар жана сунуштар өчөт. Түп нускаларды өзүнчө сактаңыз.</p>
      <label className="vDrop"><Plus/>Документ кошуу<input aria-label="Документ кошуу" type="file" multiple onChange={upload}/></label>
      {files.map(({id,file})=><div className="vRow" key={id}>
        <div>{file.name}<small>{fmt(file.size/1024)} КБ</small></div>
        <button aria-label={'Жүктөө '+file.name} onClick={()=>download(file,file.name)}><Download size={17}/></button>
        <button aria-label={'Өчүрүү '+file.name} onClick={async()=>{
          if(confirm(file.name+' файлын бардык сунуштардан жана жергиликтүү сактагычтан өчүрөсүзбү?')&&await persist('files','delete',id))list(old=>old.filter(f=>f.id!==id))
        }}><Trash2 size={17}/></button>
      </div>)}
    </>}
    {ready&&tab===1&&<><h2>Менин компаниям</h2><p>Бул маалымат бардык сунуштардын жыйынтыгында колдонулат.</p>
      {Object.entries(profileFields).map(([k,name])=><label key={k}>{name}<input value={profile[k]||''} onChange={e=>{
        const p={...profile,[k]:e.target.value};setProfile(p);persist('profile','put',p)
      }}/></label>)}</>}
    {ready&&tab===2&&<><h2>Сунуштарым</h2>
      {!drafts.length&&<p>Тендерди ачып, «Сунуш даярдоо» баскычын басыңыз.</p>}
      {drafts.map(d=><div className="vRow" key={d.id}><button onClick={()=>{select(d.id);next(0);go(3)}}>№ {d.item.number} · {d.item.title}</button>
        <button aria-label="Долбоорду өчүрүү" onClick={async()=>{
          if(confirm('Сунуштун долбоорун өчүрөсүзбү?')&&await persist('drafts','delete',d.id))setDrafts(old=>old.filter(x=>x.id!==d.id))
        }}><Trash2 size={17}/></button></div>)}</>}
    {ready&&tab===3&&draft&&<Bid {...{draft,update,profile,files,step,next,go}}/>}
  </dialog>
}

function Bid({draft:d,update,profile,files,step,next,go}){
  const {lots,item,requirements}=d
  const chosen=lots.map((l,i)=>({...l,i})).filter(l=>l.checked)
  const ids=k=>files.filter(f=>d[k]?.includes(f.id))
  function attach(k){
    return <div className="vFiles"><small>Тиркемелер · {ids(k).length}</small>
      {files.map(({id,file})=><label key={id}><input type="checkbox" checked={!!d[k]?.includes(id)}
        onChange={e=>update({[k]:e.target.checked?[...(d[k]||[]),id]:d[k].filter(x=>x!==id)})}/>{file.name}</label>)}
      <button onClick={()=>go(0)}>+ Документ кошуу</button></div>
  }
  function input(k,title,number=false){
    return <label>{title}<input type={number?'number':'text'} min={number?0:undefined} step={number?'any':undefined}
      value={d[k]??''} onChange={e=>update({[k]:e.target.value})}/></label>
  }
  const rowPrice=(l)=>Math.round(parse(l.qty)*parse(l.cost)*(1+parse(l.margin)/100)*100)/100
  const total=chosen.reduce((sum,l)=>sum+rowPrice(l),0)
  const guarantee=parse(d.base||item.amount)*parse(d.rate)/100
  const validGuarantee=d.rate!==''&&d.rate!=null&&parse(d.rate)>=0&&parse(d.rate)<=100&&parse(d.base||item.amount)>0
  const checked=[chosen.length>0&&chosen.every(l=>l.name.trim()),requirements.length>0&&requirements.every((r,i)=>r.trim()&&ids('req'+i).length),
    chosen.length>0&&chosen.every(l=>parse(l.qty)>0&&parse(l.cost)>0&&parse(l.margin)>=0&&l.spec?.trim()),
    d.exempt||validGuarantee&&parse(d.days)>0&&d.form?.trim()&&ids('guarantee').length,
    conditions.every((c,i)=>d['condition'+i]==='Туура келет'),!!d.reviewed]
  const progress=checked.filter(Boolean).length
  const report=[
    'ДОЛБООР · Порталга тапшырылган жок','№ '+item.number,item.title,item.buyer,item.url,
    ...Object.entries(profileFields).map(([k,t])=>t+' — '+(profile[k]||'—')),
    ...chosen.map(l=>[l.name,l.details,'Сунуш · '+fmt(rowPrice(l))+' сом',l.spec,...ids('lot'+l.i).map(f=>f.file.name)].join('\n')),
    'Жалпы баа · '+fmt(total)+' сом',
    ...requirements.map((r,i)=>r+' — '+ids('req'+i).map(f=>f.file.name).join(', ')),
    d.exempt?'Кепилдик талап кылынбайт':('ГОПП · '+(validGuarantee?fmt(guarantee)+' сом':'—')+' · '+(d.days||'—')+' күн · '+(d.form||'')+' '+(d.note||'')),
    ...(!d.exempt?ids('guarantee').map(f=>f.file.name):[]),
    ...conditions.map((c,i)=>c+' — '+(d['condition'+i]||'—')+' '+(d['note'+i]||'')),d.offer
  ].join('\n')
  function patchLot(i,change){update({lots:lots.map((l,j)=>j===i?{...l,...change}:l)})}
  return <>
    <h2>№ {item.number} · {fmt(total)} сом</h2><p>{item.title} · {item.deadline}</p>
    <small>Долбоор · {progress}/6 бөлүм белгиленди · Порталга жөнөтүлгөн жок</small>
    <progress value={progress} max="6"/>
    <nav>{stages.map((s,i)=><button key={s} aria-pressed={step===i} onClick={()=>next(i)}>{checked[i]?<Check size={15}/>:i+1} {s}</button>)}</nav>
    {step===0&&<>
      {lots.length>0&&<button onClick={()=>update({lots:lots.map(l=>({...l,checked:chosen.length!==lots.length}))})}>{chosen.length===lots.length?'Тандоону алып салуу':'Баарын тандоо'}</button>}
      {!lots.length&&<p>Лоттор табылган жок. Порталдагы аталышты кол менен киргизиңиз.</p>}
      {lots.map((l,i)=><div className="vCard" key={i}>
        <label><input type="checkbox" checked={!!l.checked} onChange={e=>patchLot(i,{checked:e.target.checked})}/>{l.name||'Лот '+(i+1)}</label>
        {l.manual&&<input aria-label="Лоттун аталышы" value={l.name} onChange={e=>patchLot(i,{name:e.target.value})}/>}
        <small>{l.details}</small></div>)}
      <button onClick={()=>update({lots:[...lots,{manual:true,name:'',checked:true}]})}>+ Лот кошуу</button>
    </>}
    {step===1&&<>
      <p>Талаптарды портал менен салыштырып, ар бирине тийиштүү документтерди тандаңыз.</p>
      {requirements.map((r,i)=><div className="vCard" key={i}><label>Талап {i+1}<textarea value={r} onChange={e=>update({requirements:requirements.map((v,j)=>i===j?e.target.value:v)})}/></label>{attach('req'+i)}</div>)}
      <button onClick={()=>update({requirements:[...requirements,'']})}>+ Талап кошуу</button>
    </>}
    {step===2&&<>
      {!chosen.length&&<button onClick={()=>next(0)}>Алгач лот тандаңыз</button>}
      {chosen.map(l=><div className="vCard" key={l.i}><strong>{l.name}</strong>
        <div className="vCols">{[['qty','Саны'],['cost','Бирдиктин наркы, сом'],['margin','Үстөк, %']].map(([k,t])=>
          <label key={k}>{t}<input type="number" min="0" step="any" value={l[k]??''} onChange={e=>patchLot(l.i,{[k]:e.target.value})}/></label>)}</div>
        <strong>Лоттун баасы · {fmt(rowPrice(l))} сом</strong>
        <label>Техникалык спецификация<textarea value={l.spec||''} onChange={e=>patchLot(l.i,{spec:e.target.value})}/></label>{attach('lot'+l.i)}</div>)}
    </>}
    {step===3&&<>
      <label><input type="checkbox" checked={!!d.exempt} onChange={e=>update({exempt:e.target.checked})}/>Кепилдик талап кылынбайт</label>
      {!d.exempt&&<><p>Негизги сумманы, пайызды жана мөөнөттү ушул тендердин шарттарынан тактаңыз.</p>
        <div className="vCols">{input('base','Пландалган сумма · '+item.amount,true)}{input('rate','ГОПП, %',true)}{input('days','Мөөнөтү, күн',true)}</div>
        <strong>Кепилдик · {validGuarantee?fmt(guarantee)+' сом':'—'}</strong>
        {input('form','Кепилдиктин формасы')}{input('note','Кошумча маалымат')}{attach('guarantee')}</>}
    </>}
    {step===4&&<><p>Бул кыскача тизме. Порталдагы толук шарттарды окуп, ар бирине өзүңүз жооп бериңиз.</p>
      {conditions.map((c,i)=><div className="vCard" key={c}><label>{i+1}. {c}
        <select value={d['condition'+i]||''} onChange={e=>update({['condition'+i]:e.target.value})}>
          <option value="">Тандаңыз</option><option>Туура келет</option><option>Туура келбейт</option></select></label>
        {input('note'+i,'Эскертүү')}</div>)}</>}
    {step===5&&<>
      <label>Сунуштун тексти<textarea value={d.offer||''} onChange={e=>update({offer:e.target.value})}/></label>
      <pre>{report}</pre>
      <label><input type="checkbox" checked={!!d.reviewed} onChange={e=>update({reviewed:e.target.checked})}/>Долбоорду текшердим</label>
      <p>Текстке тиркемелердин аттары гана кирет. Документтерди расмий порталда өзүңүз тиркеңиз.</p>
      <button onClick={()=>download(new Blob([report],{type:'text/plain;charset=utf-8'}),item.number+'.txt')}>Долбоорду жүктөө</button>
      <a href={item.url} target="_blank" rel="noreferrer">Порталда ачуу ↗</a>
    </>}
    <div className="vBottom"><button disabled={!step} onClick={()=>next(step-1)}>Артка</button>
      {step<5&&<button className="vNext" onClick={()=>next(step+1)}>Кийинки →</button>}</div>
  </>
}
