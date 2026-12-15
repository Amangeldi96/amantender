import React,{useRef,useState} from 'react'
import {SlidersHorizontal,X} from 'lucide-react'

const format=n=>n.toLocaleString('ru-RU')
export default function AmountFilter({minimum,onChange}){
  const dialog=useRef(null)
  const field=useRef(null)
  const [draft,setDraft]=useState('')
  function apply(n){
    onChange(n)
    dialog.current.close()
  }
  return <>
    <button className="amountTrigger" aria-haspopup="dialog" data-active={minimum>0} onClick={()=>{
      setDraft(minimum?String(minimum):'')
      dialog.current.showModal()
      field.current.focus()
      field.current.select()
    }}>
      <SlidersHorizontal size={18}/>{minimum?format(minimum)+' сомдон':'Сумма'}
    </button>
    <dialog ref={dialog} className="amountDialog" aria-labelledby="amountTitle" onClick={e=>{
      if(e.target===dialog.current)dialog.current.close()
    }}>
      <form onSubmit={e=>{e.preventDefault();apply(Number(draft))}}>
        <header><h2 id="amountTitle">Тендердин суммасы</h2>
          <button type="button" aria-label="Жабуу" onClick={()=>dialog.current.close()}><X size={19}/></button>
        </header>
        <label htmlFor="minSum">Канча сомдон баштап көрсөтөлү?</label>
        <div className="sumField">
          <input ref={field} id="minSum" inputMode="numeric" autoComplete="off" placeholder="0" value={draft}
            onChange={e=>{const n=e.target.value.replace(/\s/g,'');if(/^\d{0,14}$/.test(n))setDraft(n)}}/>
          <strong>сом</strong>
        </div>
        <div className="sumChoices">{[100000,400000,500000,1000000].map(n=>
          <button type="button" key={n} aria-pressed={Number(draft)===n} onClick={()=>setDraft(String(n))}>{format(n)}</button>)}</div>
        <footer><button type="button" onClick={()=>apply(0)}>Тазалоо</button><button type="submit">Колдонуу</button></footer>
      </form>
    </dialog>
  </>
}
