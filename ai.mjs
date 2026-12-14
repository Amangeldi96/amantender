import {details} from './details.mjs'
import {readFileSync,writeFileSync,renameSync,mkdirSync,existsSync} from 'node:fs'
import {join} from 'node:path'

// The OpenAI key lives only in the server environment (.env next to this file, or the host's variables).
try{if(existsSync('.env'))process.loadEnvFile('.env')}catch{}
const model=process.env.OPENAI_MODEL||'gpt-6-luna'
export const defaultExclude=['Бензин, дизель жана башка күйүүчү май','Тамак-аш','Медициналык аппараттар жана жабдуулар','Компьютерлер жана оргтехника','Канцелярия','Үй буюмдары жана чарба товарлары']

const norm=s=>String(s||'').toLowerCase().replace(/[«»"'“”„`]/g,' ').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
const stop=new Set(['оао','ооо','ао','гу','гп','мп','оф','ми','кр','и','в','по','на','для','филиал','кыргызской','республики','кыргызстан','кыргыз','города','город','шаары','шаардык','района','район','области','облусу','обл'])
export function ai(dir){
  const file=join(dir,'ai.json')
  let config={orgs:[],exclude:defaultExclude,cache:{},log:[],error:''}
  try{config={...config,...JSON.parse(readFileSync(file,'utf8'))}}catch{}
  function save(){
    mkdirSync(dir,{recursive:true})
    const keys=Object.keys(config.cache)
    if(keys.length>1500)for(const k of keys.slice(0,keys.length-1500))delete config.cache[k]
    config.log=config.log.slice(-30)
    writeFileSync(file+'.tmp',JSON.stringify(config))
    renameSync(file+'.tmp',file)
  }
  function watched(item){
    const buyer=norm(item.buyer)
    if(!buyer)return ''
    return config.orgs.find(org=>{
      const name=norm(org)
      if(!name)return false
      if(buyer.includes(name)||name.includes(buyer))return true
      const words=name.split(' ').filter(w=>w.length>2&&!stop.has(w))
      const have=buyer.split(' ')
      // Compare word stems so that "мэрия"/"мэрии" or "бишкек"/"бишкекская" still match.
      return words.length>0&&words.every(w=>{const stem=w.slice(0,Math.max(4,w.length-2));return have.some(b=>b.startsWith(stem))})
    })||''
  }
  async function describe(item){
    let text=''
    try{
      const d=await details(item)
      text=d.blocks.filter(b=>b.cells).map(b=>b.cells.join(' | ')).join('\n')
    }catch{}
    return text.slice(0,2500)
  }
  async function classify(item){
    const cached=config.cache[item.url]
    if(cached)return cached
    const key=process.env.OPENAI_API_KEY
    if(!key)return null
    const lots=await describe(item)
    const categories=config.exclude
    const body={model,input:[
      {role:'system',content:'Сен мамлекеттик сатып алуулардын тендерлерин товардын түрү боюнча бөлүштүрөсүң. Тендер ТӨМӨНКҮ категориялардын бирине таандык болсо exclude=true кой, болбосо exclude=false. Шек болсо exclude=false. Категориялар:\n- '+categories.join('\n- ')},
      {role:'user',content:'Аталышы: '+item.title+'\nУюм: '+item.buyer+'\nСумма: '+item.amount+(lots?'\nЛоттор:\n'+lots:'')}
    ],text:{format:{type:'json_schema',name:'verdict',strict:true,schema:{type:'object',additionalProperties:false,
      properties:{exclude:{type:'boolean'},category:{type:'string',description:'Товардын түрү, 2-4 сөз, кыргызча'}},required:['exclude','category']}}}}
    const res=await fetch('https://api.openai.com/v1/responses',{method:'POST',signal:AbortSignal.timeout(45000),
      headers:{authorization:'Bearer '+key,'content-type':'application/json'},body:JSON.stringify(body)})
    if(!res.ok){
      const e=await res.json().catch(()=>({}))
      throw Error('OpenAI '+res.status+(e.error?.message?': '+String(e.error.message).slice(0,160):''))
    }
    const data=await res.json()
    const out=data.output?.flatMap(o=>o.content||[]).find(c=>c.type==='output_text')?.text
    const verdict=JSON.parse(out)
    if(typeof verdict.exclude!=='boolean')throw Error('OpenAI: unexpected answer')
    const result={exclude:verdict.exclude,category:String(verdict.category||'').slice(0,80)}
    config.cache[item.url]=result
    return result
  }
  // Returns {send, category, watched}. Fails open: if the AI is unreachable the tender is still sent.
  async function decide(item){
    const org=watched(item)
    if(org){note(item,'priority','');return {send:true,watched:org}}
    try{
      const v=await classify(item)
      config.error=''
      if(!v){return {send:true}}
      note(item,v.exclude?'skip':'send',v.category)
      return {send:!v.exclude,category:v.category}
    }catch(e){
      config.error=e.message;save()
      console.warn('AI',e.message)
      return {send:true}
    }
  }
  function note(item,action,category){
    if(config.log.some(l=>l.url===item.url))return
    config.log.push({url:item.url,number:item.number,title:item.title,buyer:item.buyer,action,category,at:Date.now()})
    save()
  }
  function view(){
    return {hasKey:!!process.env.OPENAI_API_KEY,model,orgs:config.orgs,exclude:config.exclude,error:config.error,log:config.log.slice().reverse()}
  }
  function update({action,value}){
    const v=typeof value==='string'?value.replace(/\s+/g,' ').trim():''
    if(action==='addOrg'){if(!v||v.length>200||config.orgs.length>=100)throw Error();if(!config.orgs.some(o=>norm(o)===norm(v)))config.orgs.push(v)}
    else if(action==='removeOrg')config.orgs=config.orgs.filter(o=>o!==v)
    else if(action==='addExclude'){if(!v||v.length>120||config.exclude.length>=40)throw Error();if(!config.exclude.includes(v)){config.exclude.push(v);config.cache={}}}
    else if(action==='removeExclude'){config.exclude=config.exclude.filter(o=>o!==v);config.cache={}}
    else if(action==='resetExclude'){config.exclude=defaultExclude;config.cache={}}
    else if(action!=='status')throw Error()
    save()
    return view()
  }
  return {watched,decide,update,view}
}
