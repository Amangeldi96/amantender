import {recipient} from './groups.mjs'
import {ai} from './ai.mjs'
import {fork} from 'node:child_process'
import {join} from 'node:path'
import {homedir} from 'node:os'
import {existsSync,readFileSync,writeFileSync,renameSync,mkdirSync} from 'node:fs'

export function eligible(i){
  const amount=i.amount.replace(/[\s\u00a0]/g,'').replace(/,(?=\d{3}(?:,|\.|$))/g,'').replace(',','.')
  return /^(товары|goods|товарлар)$/iu.test(i.type.trim()) && /^\d+(\.\d+)?$/.test(amount) && Number(amount)>400000
}
export function whatsapp(server,items){
  const dir=server.cloudOrigin?join(process.env.DATA_DIR||'/data','wa'):join(process.env.LOCALAPPDATA||homedir(),'AmanTenderWA')
  const file=join(dir,'settings.json')
  const helper=ai(dir)
  let config={enabled:false,seen:[]}, client, code='',lastPair=0,qr='',status='idle',error='',sending=false
  const active=()=>!!server.cloudOrigin||server.httpServer?.address()?.port===4186
  function save(){
    mkdirSync(dir,{recursive:true})
    writeFileSync(file+'.tmp',JSON.stringify(config))
    renameSync(file+'.tmp',file)
  }
  let retries=0,retryTimer,watchdog,sequence=0
  const pending=new Map()
  function request(action,...args){
    return new Promise((resolve,reject)=>{
      if(!client?.connected)return reject(Error('offline'))
      const id=++sequence
      const timer=setTimeout(()=>{pending.delete(id);reject(Error('timeout'))},45000)
      pending.set(id,{resolve,reject,timer})
      client.send({id,action,args},e=>{if(e){clearTimeout(timer);pending.delete(id);reject(e)}})
    })
  }
  function connect(){
    if(client)return
    clearTimeout(retryTimer)
    status='starting';error='';qr=''
    const c=fork(join(process.cwd(),'wa-worker.mjs'),[dir],{windowsHide:true,execArgv:['--use-system-ca']})
    client=c
    function watch(){
      clearTimeout(watchdog)
      watchdog=setTimeout(()=>{if(client===c&&c.connected)c.disconnect()},status==='code'?200000:90000)
    }
    watch()
    c.on('message',m=>{
      if(client!==c)return
      if(m.id){
        const p=pending.get(m.id)
        if(p){clearTimeout(p.timer);pending.delete(m.id);m.failed?p.reject(Error('WA')):p.resolve(m.value)}
        return
      }
      console.warn(new Date().toISOString(),'WA',m.status)
      code=m.code||'';qr=m.qr||''
      status=['ready','qr','code'].includes(m.status)?m.status:'starting'
      error=m.status==='pairing'?'WhatsApp сессиясы аяктады. Жаңы QR-код даярдалууда.':''
      if(status==='ready'){
        clearTimeout(watchdog);retries=0;c.sender=m.sender
        if(config.sender!==m.sender&&config.enabled){config.enabled=false;save()}
      }else watch()
    })
    function lost(){
      if(client!==c)return
      clearTimeout(watchdog)
      for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('offline'))}
      pending.clear();client=null;code='';qr=''
      if(retries++<3){
        status='starting';error='Байланыш калыбына келтирилүүдө…'
        retryTimer=setTimeout(connect,3000*retries)
      }else{status='idle';error='WhatsApp менен байланыш үзүлдү. Кайра туташтырыңыз.';retries=0}
    }
    c.once('exit',lost)
    c.once('error',lost)
  }
  server.httpServer.once('listening',()=>{
    if(active()&&existsSync(file)){
      config=JSON.parse(readFileSync(file,'utf8'))
      if(config.enabled)void connect()
    }
  })
  server.httpServer.once('close',()=>{clearTimeout(retryTimer);clearTimeout(watchdog);if(client?.connected)client.disconnect();client=null})
  function allowed(req){
    const host=req.headers.host
    const sameOrigin=server.cloudOrigin
      ? req.headers.origin===server.cloudOrigin
      : ['localhost:4186','127.0.0.1:4186','[::1]:4186'].includes(host)&&
        ['::1','127.0.0.1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)&&req.headers.origin==='http://'+host
    return active()&&sameOrigin&&req.method==='POST'&&req.headers['x-tender']==='1'
  }
  server.middlewares.use('/api/ai',async(req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Content-Type','application/json')
    if(!allowed(req)){res.statusCode=403;return res.end('{}')}
    try{
      let body=''
      for await(const chunk of req){body+=chunk;if(body.length>1024)throw Error()}
      res.end(JSON.stringify(helper.update(JSON.parse(body))))
    }catch{res.statusCode=400;res.end('{}')}
  })
  server.middlewares.use('/api/wa',async(req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Content-Type','application/json')
    const host=req.headers.host
    const sameOrigin=server.cloudOrigin
      ? req.headers.origin===server.cloudOrigin
      : ['localhost:4186','127.0.0.1:4186','[::1]:4186'].includes(host)&&
        ['::1','127.0.0.1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)&&req.headers.origin==='http://'+host
    if(!active()||!sameOrigin||req.method!=='POST'||req.headers['x-tender']!=='1'){
      res.statusCode=403;return res.end('{}')
    }
    try{
      let body=''
      for await(const chunk of req){body+=chunk;if(body.length>256)throw Error()}
      const {action,phone,group,senderPhone}=JSON.parse(body)
      if(action==='pair'){
        if(status!=='qr'||typeof senderPhone!=='string'||!/^[1-9]\d{7,14}$/.test(senderPhone))throw Error()
        if(Date.now()-lastPair<60000){res.statusCode=429;return res.end('{}')}
        lastPair=Date.now()
        await request('pair',senderPhone)
      }
      if(action==='cancelPair'&&status==='code')await request('cancelPair')
      if(action==='groups'){
        if(status!=='ready')throw Error()
        return res.end(JSON.stringify({groups:await request('groups')}))
      }
      if(action==='connect')void connect()
      if(action==='stop'){config.enabled=false;save();error=''}
      if(action==='enable'){
        if(status!=='ready'||config.enabled||!items().length)throw Error()
        const session=client
        const target=await recipient({group,phone},request)
        if(client!==session||status!=='ready'||!target.to||target.to===client.sender||config.enabled)throw Error()
        config={sender:client.sender,...target,enabled:true,after:Date.now(),seen:items().map(i=>i.url)}
        save();error=''
      }
      if(action==='logout'){
        config={enabled:false,seen:[]};save()
        if(client)await request('logout')
        clearTimeout(watchdog);clearTimeout(retryTimer);client=null;status='idle';qr='';error=''
      }
      res.end(JSON.stringify({status,qr,code:status==='code'?code:undefined,error,enabled:config.enabled,phone:config.phone,groupName:config.groupName,last:config.last}))
    }catch{res.statusCode=400;res.end('{}')}
  })
  return async function notify(){
    if(!active()||sending||status!=='ready'||!config.enabled)return
    sending=true
    const current=config
    try{
      const seen=new Set(current.seen)
      const list=items().slice().reverse()
      // Tenders from watched organisations go out first.
      const ordered=[...list.filter(i=>helper.watched(i)),...list.filter(i=>!helper.watched(i))]
      for(const i of ordered){
        if(!current.enabled||current!==config||status!=='ready')break
        if(seen.has(i.url))continue
        const priority=helper.watched(i)&&/^(товары|goods|товарлар)$/iu.test(i.type.trim())
        if(!priority&&!eligible(i))continue
        const [date,time]=i.published.split(' ')
        if(Date.parse(date.split('.').reverse().join('-')+'T'+time+':00+06:00')<current.after-60000)continue
        const verdict=await helper.decide(i)
        if(!current.enabled||current!==config||status!=='ready')break
        seen.add(i.url);current.seen.push(i.url);save()
        if(!verdict.send)continue
        await request('send',current.to,[(verdict.watched?'⭐ Тандалган уюм · ':'🔔 ')+'Жаңы тендер №'+i.number,i.title,i.amount+' сом',i.buyer,'Акыркы мөөнөт · '+i.deadline,...(verdict.category?['🤖 '+verdict.category]:[]),i.url].join('\n'),{linkPreview:false,sendSeen:false})
        current.last=i.number;save()
        await new Promise(resolve=>setTimeout(resolve,2000))
      }
    }catch{current.enabled=false;error='Жөнөтүү токтоду. Акыркы билдирүүнү WhatsApp аркылуу текшериңиз.';save()}
    finally{sending=false}
  }
}




