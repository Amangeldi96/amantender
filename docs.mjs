import {details} from './details.mjs'
import {lotDetails} from './lots.mjs'
import {createHash} from 'node:crypto'
import {get} from 'node:https'
import {setTimeout as pause} from 'node:timers/promises'

const LIMIT=15*1024*1024
const types={pdf:'application/pdf',doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls:'application/vnd.ms-excel',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',zip:'application/zip',rar:'application/vnd.rar',txt:'text/plain'}

// The portals now and then drop a request or answer 500, so try again before giving up.
async function retry(work){
  for(let attempt=1;;attempt++){
    try{return await work()}
    catch(e){
      if(attempt===3||e.message==='Too large')throw e
      await pause(2000*attempt)
    }
  }
}
// Every document of a tender: the general ones and those attached to each lot.
export async function listFiles(order){
  const session={}
  const data=await retry(()=>details(order,session))
  const files=data.docs.map(([url,name])=>({url,name,lot:'',session}))
  const lots=data.blocks.filter(b=>b.lot!==undefined).slice(0,20)
  for(const b of lots){
    try{
      const own={}
      const lot=await retry(()=>lotDetails(order,b.lot,own))
      const text=[b.cells.join(' | '),...lot.rows.map(r=>r.map(([,v])=>v).join(' | '))].join(' / ').slice(0,400)
      for(const [url,name] of lot.docs)files.push({url,name,lot:text,session:own})
    }catch(e){console.warn('Lot documents',order.number,b.lot,e.message)}
  }
  return files
}
// The portals put raw file names into the response headers; a dash "—" there is not valid HTTP and fetch() refuses the file.
// Node's lenient parser accepts such headers.
function open(order,file){
  return new Promise((resolve,reject)=>{
    const req=get(file.url,{agent:false,insecureHTTPParser:true,headers:{cookie:file.session.cookie||'',referer:order.url},signal:AbortSignal.timeout(60000)},resolve)
    req.on('error',reject)
  })
}
export async function download(order,file){
  const res=await open(order,file)
  const parts=[]
  let size=0
  try{
    if(res.statusCode!==200||res.headers['content-type']?.includes('text/html'))throw Error('Unavailable '+res.statusCode)
    if(Number(res.headers['content-length'])>LIMIT)throw Error('Too large')
    for await(const part of res){
      size+=part.length
      if(size>LIMIT)throw Error('Too large')
      parts.push(part)
    }
  }finally{res.destroy()}
  if(!size)throw Error('Empty document')
  const body=Buffer.concat(parts)
  const pdf=body.subarray(0,5).toString()==='%PDF-'
  let name=file.name.replace(/[\\/:*?"<>|\p{Cc}]+/gu,' ').replace(/\s+/g,' ').trim().slice(-150)||'Документ'
  if(pdf&&!/\.pdf$/i.test(name))name+='.pdf'
  const type=pdf?types.pdf:types[name.split('.').pop().toLowerCase()]||'application/octet-stream'
  return {name,type,size,data:body.toString('base64'),hash:createHash('sha256').update(body).digest('hex')}
}
// Documents about construction materials, chosen by the AI and downloaded one by one. A broken file never stops the others.
export async function* constructionFiles(order,pick){
  const files=await listFiles(order)
  if(!files.length)return
  const sent=new Set()
  for(const file of await pick(order,files)){
    try{
      const media=await retry(()=>download(order,file))
      if(sent.has(media.hash))continue
      sent.add(media.hash)
      yield media
    }catch(e){console.warn('Document',order.number,e.message,e.cause?.code||'')}
  }
}
