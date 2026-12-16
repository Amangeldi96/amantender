import React from 'react'
import {CalendarDays,Layers,Search,Sparkles,MessageCircle,Calculator} from 'lucide-react'

export default function MobileNav({period,choose}){
  const page=()=>document.querySelector('.orders')
  const go=value=>{choose(value);page().scrollTo({top:0})}
  const open=selector=>page().querySelector(selector).click()
  function search(){
    const input=page().querySelector('.orderTools input[type=search]')
    // Focus inside the tap, otherwise iPhone does not open the keyboard.
    input.focus({preventScroll:true})
    input.scrollIntoView({block:'center'})
  }
  return <nav className="mobileNav" aria-label="Меню">
    <button type="button" aria-pressed={period==='today'} onClick={()=>go('today')}><CalendarDays size={21}/>Бүгүн</button>
    <button type="button" aria-pressed={period==='all'} onClick={()=>go('all')}><Layers size={21}/>Баары</button>
    <button type="button" onClick={search}><Search size={21}/>Издөө</button>
    <button type="button" onClick={()=>open('.amanSide .calcOpen')}><Calculator size={21}/>Эсептөө</button>
    <button type="button" onClick={()=>open('.aiBtn')}><Sparkles size={21}/>ИИ</button>
    <button type="button" onClick={()=>open('.waBtn')}><MessageCircle size={21}/>WhatsApp</button>
  </nav>
}
