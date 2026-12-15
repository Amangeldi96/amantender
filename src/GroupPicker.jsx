import React,{useState} from 'react'
import {Search,Check} from 'lucide-react'

export default function GroupPicker({groups,group,pick,label}){
  const [find,setFind]=useState('')
  const query=find.trim().toLowerCase()
  const matches=groups.filter(g=>g.name.toLowerCase().includes(query)||g.id.slice(-9,-5).includes(query))
  return <div className="waPicker">
    <label className="waFind">
      <Search size={17}/>
      <input type="search" aria-label={label+' издөө'} placeholder={'Топ издөө · '+groups.length+' топ'} value={find}
        onKeyDown={e=>{if(e.key==='Enter')e.preventDefault()}} onChange={e=>setFind(e.target.value)}/>
    </label>
    <div className="waList" role="listbox" aria-label={label}>
      {matches.map(g=><button type="button" role="option" aria-selected={group===g.id} key={g.id} className={group===g.id?'on':''} onClick={()=>pick(g.id)}>
        <span className="waAva" aria-hidden="true">{[...g.name.replace(/[^\p{L}\p{N}]/gu,'')][0]?.toUpperCase()||'#'}</span>
        <span className="waName" title={g.name}>{g.name}<small>· {g.id.slice(-9,-5)}</small></span>
        {group===g.id&&<Check size={18}/>}
      </button>)}
      {!matches.length&&<p className="waEmpty">Мындай топ табылган жок</p>}
    </div>
  </div>
}
