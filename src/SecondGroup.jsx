import GroupPicker from './GroupPicker'
import React,{useState} from 'react'
import {labels} from '../second-group.mjs'

function Rule({rule}){
  return <div className="ruleSummary">
    <strong>{rule.min.toLocaleString('ru-RU')} – {rule.max==null?'∞':rule.max.toLocaleString('ru-RU')} сом</strong>
    {rule.materialsOnly&&<p><b>Курулуш материалдары гана · аралаш лоттор өтпөйт</b></p>}<p>{rule.criteria}</p>
    <small>{rule.fields.map(k=>labels[k]).join(' · ')}</small>
    <p>{rule.language==='ky'?'Кыргызча':'Орусча'} · {rule.files?'3 документке чейин':'Текст гана'}</p>
  </div>
}
export default function SecondGroup({state,refresh}){
  const saved=state.second
  const [strict,setStrict]=useState(!!saved?.rule?.materialsOnly)
  const [edit,setEdit]=useState(false)
  const [groups,setGroups]=useState([])
  const [group,pick]=useState(saved?.group||'')
  const [instruction,write]=useState(saved?.instruction||'')
  const [preview,setPreview]=useState(null)
  const [busy,setBusy]=useState(false)
  const [error,warn]=useState('')
  const selected=groups.find(g=>g.id===group)
  async function run(action){
    setBusy(true);warn('')
    try{
      const res=await fetch('/api/wa',{method:'POST',headers:{'X-Tender':'1','Content-Type':'application/json'},
        body:JSON.stringify({action,group,instruction,materialsOnly:strict,revision:preview?.revision})})
      if(!res.ok)throw Error()
      const data=await res.json()
      if(action==='groups'){
        const options=data.groups.filter(g=>g.id!==state.primary&&!Object.values(state.additional||{}).some(x=>x.group===g.id))
        setGroups(options);setEdit(true);setPreview(null)
        if(!options.length)warn('Башка жеткиликтүү топ табылган жок.')
      }else if(action==='planSecond')setPreview(data)
      else{setEdit(false);setPreview(null);refresh(data)}
    }catch{warn(action==='planSecond'?'AI эрежени даярдай алган жок. API жана нускаманы текшериңиз.':'Топту кайра тандап, байланышты текшериңиз.')}
    finally{setBusy(false)}
  }
  return <div className="secondGroup">
    <h3>2-топ · AI нускамасы</h3>
    {saved&&<><strong>{saved.name} · {saved.enabled?'Иштеп жатат':'Токтотулду'}</strong>
      {!edit&&<Rule rule={saved.rule}/>}
      {saved.last&&<small>Акыркы билдирүү №{saved.last}</small>}
      {saved.error&&<p role="alert">{saved.error}</p>}
      {saved.enabled&&<button disabled={busy} className="waGhost" onClick={()=>run('stopSecond')}>2-топту токтотуу</button>}</>}
    {!state.hasAI?<p role="alert">AI үчүн серверге OpenAI ачкычы керек.</p>:
    !edit?<button disabled={busy} className="waMain" onClick={()=>run('groups')}>{busy?'Топтор жүктөлүүдө…':saved?'2-топту жөндөө':'+ Экинчи топту кошуу'}</button>:
    <fieldset disabled={busy}>
      {groups.length>0&&<GroupPicker groups={groups} group={group} label="Экинчи топ" pick={id=>{pick(id);setPreview(null)}}/>}
      {selected&&<>
        <label className="materialsOnly"><input type="checkbox" checked={strict} onChange={e=>{setStrict(e.target.checked);setPreview(null)}}/>Курулуш материалдары гана</label>
        <label>AI бул топко эмнени, канча сомдон жана кандай жөнөтсүн?
          <textarea rows={6} maxLength={1500} value={instruction} onChange={e=>{write(e.target.value);setPreview(null)}}
            placeholder="500 миңден 2 млн сомго чейин ноутбук жана принтер гана. Картридждерди жөнөтпө. Кыргызча аталышын, суммасын, мөөнөтүн жана шилтемесин жаз. Техникалык документтерди кош."/>
        </label>
        <small>Тандалган аймактардагы жаңы товарлар гана. Нускама жана тендердин маалыматы OpenAI аркылуу иштетилет. Жеке маалымат жазбаңыз.</small>
        {!preview?<button className="waMain" disabled={!instruction.trim()} onClick={()=>run('planSecond')}>{busy?'AI талдап жатат…':'AI шарттарын көрүү'}</button>:<>
          <Rule rule={preview.rule}/>
          {preview.sample&&<><small>Билдирүүнүн форматы · үлгү</small><pre>{preview.sample}</pre></>}
          <button className="waMain" onClick={()=>run('enableSecond')}>«{selected.name}» тобуна иштетүү</button>
        </>}
      </>}
      <button className="waGhost" onClick={()=>{setEdit(false);warn('')}}>Артка</button>
    </fieldset>}
    {error&&<p role="alert">{error}</p>}
  </div>
}
