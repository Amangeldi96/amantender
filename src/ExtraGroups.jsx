import React,{useState} from 'react'
import {ChevronDown,Plus,Sparkles,X} from 'lucide-react'
import GroupPicker from './GroupPicker'
import './extra-groups.css'

const amount=n=>Number(n).toLocaleString('ru-RU')
const range=({min,max})=>amount(min)+' – '+(max==null?'∞':amount(max))+' сом'

function Editor({slot,saved,state,refresh,close}){
  const [groups,setGroups]=useState([])
  const [group,pick]=useState(saved?.group||'')
  const [min,low]=useState(String(saved?.rule.min??0))
  const [max,high]=useState(String(saved?.rule.max??''))
  const [all,toggle]=useState(saved?.rule.all??true)
  const [tags,setTags]=useState(saved?.rule.filters||[])
  const [draft,write]=useState('')
  const [busy,wait]=useState(false)
  const [error,warn]=useState('')
  const filters=[...new Set([...tags,draft.trim()].filter(Boolean))]
  const valid=n=>/^\d+(\.\d{1,2})?$/.test(n)&&Number(n)<=1e12
  const validRange=valid(min)&&(max===''||valid(max)&&Number(max)>=Number(min))
  const options=groups.filter(g=>g.id!==state.primary&&g.id!==state.second?.group&&
    !Object.entries(state.additional||{}).some(([n,x])=>Number(n)!==slot&&x.group===g.id))
  const selected=options.find(g=>g.id===group)
  async function run(action){
    wait(true);warn('')
    try{
      const res=await fetch('/api/wa',{method:'POST',headers:{'X-Tender':'1','Content-Type':'application/json'},
        body:JSON.stringify({action,slot,group:action==='stopExtra'?saved.group:group,
          min:Number(min),max:max===''?null:Number(max),all,filters:all?[]:filters})})
      if(!res.ok)throw Error()
      const data=await res.json()
      if(action==='groups')setGroups(data.groups)
      else{
        const result=data.additional?.[slot]
        if(!result||result.enabled!==(action==='saveExtra')||result.group!==(action==='stopExtra'?saved.group:group)){
          warn('Өзгөртүү сакталган жок. WhatsApp серверин жаңыртып, кайра иштетиңиз.')
          return
        }
        refresh(data);close()
      }
    }catch{warn('Топту жана байланышты текшериңиз. Тендерлер жүктөлгөндөн кийин кайра аракет кылыңыз.')}
    finally{wait(false)}
  }
  React.useEffect(()=>{run('groups')},[])
  function add(){
    if(!draft.trim()||filters.length>12)return
    setTags(filters);write('')
  }
  return <fieldset disabled={busy} className="extraEditor">
    {options.length>0?<GroupPicker groups={options} group={group} pick={pick} label={slot+'-топ'}/>:
      busy?<small>Топтор жүктөлүүдө…</small>:<button className="waGhost" onClick={()=>run('groups')}>Бош топ жок · Жаңыртуу</button>}
    {selected&&<>
      <div className="extraPrices">
        <label>Баштап (сом)<input type="number" min="0" step="0.01" value={min} onChange={e=>low(e.target.value)}/></label>
        <label>Чейин (сом)<input type="number" min="0" step="0.01" placeholder="Чексиз" value={max} onChange={e=>high(e.target.value)}/></label>
      </div>
      {validRange?<small>{range({min,max:max||null})} · Эки чек тең кирет</small>:<p role="alert">Суммаларды текшериңиз. Жогорку чек төмөнкү чектен аз болбошу керек.</p>}
      <button className="extraSwitch" role="switch" aria-checked={all} onClick={()=>toggle(!all)}>
        <span>Баары<small>{all?'Баа чегиндеги бардык товарлар':'ИИ тандаган товарлар гана'}</small></span><i/>
      </button>
      {!all&&<div className="extraAI">
        <label htmlFor={'criteria'+slot}><Sparkles size={16}/> ИИге кайсы товарларды жазалы?</label>
        <div className="extraTags">{tags.map(t=><button key={t} aria-label={t+' алып салуу'} onClick={()=>setTags(tags.filter(x=>x!==t))}>{t}<X size={14}/></button>)}</div>
        <div className="aiAdd">
          <input id={'criteria'+slot} maxLength={200} placeholder="Мисалы, цемент гана" value={draft}
            onChange={e=>write(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();add()}}}/>
          <button aria-label="Шарт кошуу" disabled={!draft.trim()||filters.length>12} onClick={add}><Plus size={19}/></button>
        </div>
        <small>«+» менен 12ге чейин шарт кошуңуз. Бирөөсүнө дал келсе жетиштүү. Нускама жана тендер маалыматы OpenAI аркылуу текшерилет.</small>
        {!state.hasAI&&<p role="alert">ИИ үчүн серверге OpenAI ачкычы керек.</p>}
        {filters.length>12&&<p role="alert">12 шарттан ашпоого тийиш.</p>}
      </div>}
      <button className="waMain" disabled={!validRange||!all&&(!state.hasAI||!filters.length||filters.length>12)}
        onClick={()=>run('saveExtra')}>«{selected.name}» · Сактап иштетүү</button>
    </>}
    {saved?.enabled&&<button className="waGhost" onClick={()=>run('stopExtra')}>Жөнөтүүнү токтотуу</button>}
    {error&&<p role="alert">{error}</p>}
  </fieldset>
}

export default function ExtraGroups({state,refresh}){
  const [open,setOpen]=useState(null)
  if(!state.additional)return <p role="alert">3–5-топтор үчүн WhatsApp серверин жаңы версия менен кайра иштетиңиз.</p>
  return <section className="extraGroups">
    <h3>Кошумча топтор</h3>
    <small>Жаңы тендерлер 1-топтогудай номер, мекеме, аталыш, сумма, мөөнөт жана шилтеме менен келет.</small>
    {[3,4,5].map(slot=>{
      const saved=state.additional?.[slot]
      const expanded=open===slot
      return <div className="extraCard" key={slot}>
        <button className="extraHead" aria-expanded={expanded} onClick={()=>setOpen(expanded?null:slot)}>
          <b>{slot}</b><span>{saved?.name||slot+'-топту кошуу'}
            <small>{saved?range(saved.rule)+' · '+(saved.rule.all?'Баары':'ИИ · '+saved.rule.filters.length):'Топ жана баа чеги'}</small>
          </span>
          {saved&&<em>{saved.enabled?'Активдүү':'Токтоду'}</em>}
          {saved||expanded?<ChevronDown size={18}/>:<Plus size={18}/>}
        </button>
        {saved?.error&&<p role="alert">{saved.error}</p>}
        {expanded&&<Editor {...{slot,saved,state,refresh}} close={()=>setOpen(null)}/>}
      </div>
    })}
  </section>
}
