import {load} from 'cheerio'
import {createHash} from 'node:crypto'
import {downloadLotFile} from './lots.mjs'
import {resolveOrder} from './resolve-order.mjs'
import {details} from './details.mjs'

const formats={pdf:'application/pdf',doc:'application/msword',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls:'application/vnd.ms-excel',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',csv:'text/csv',txt:'text/plain'}
const files=new Map()
export async function specification(path,extract){
  if(typeof path!=='string'||!path.startsWith('/api/lot-file?'))throw Error()
  const params=new URLSearchParams(path.slice(path.indexOf('?')+1))
  const order=resolveOrder(Object.fromEntries(params))
  const lot=params.get('lot'),file=params.get('file')
  if(!order||!/^\d+$/.test(file))throw Error()
  const data=await details(order)
  if(!data.blocks.some(b=>b.value===order.number)||lot!==null&&!data.blocks.some(b=>b.lot===lot))throw Error()
  const {response,name}=await downloadLotFile(order,lot,file)
  const ext=name.split('.').pop().toLowerCase()
  if(!Object.hasOwn(formats,ext)){await response.body.cancel();throw Error()}
  let size=0
  const chunks=[]
  for await(const chunk of response.body){
    if((size+=chunk.length)>12000000)throw Error()
    chunks.push(chunk)
  }
  const bytes=Buffer.concat(chunks)
  const hash=createHash('sha256').update(bytes).digest('hex')
  if(files.has(hash))return files.get(hash)
  const content='data:'+formats[ext]+';base64,'+bytes.toString('base64')
  const attachment=formats[ext].startsWith('image/')?{type:'input_image',image_url:content,detail:'high'}:
    {type:'input_file',filename:'spec.'+ext,file_data:content}
  const result=await extract([{type:'input_text',text:'Извлеки строки технической спецификации.'},attachment])
  if(!Array.isArray(result.rows))throw Error()
  if(files.size>=60)files.delete(files.keys().next().value)
  files.set(hash,result)
  return result
}

let rates,expires=0
export function parseRates(xml){
  const $=load(xml,{xml:true})
  const date=$('CurrencyRates').attr('Date')
  const result={}
  $('Currency').each((_,el)=>{
    const code=$(el).attr('ISOCode')
    const rate=Number($(el).find('Value').text().replace(',','.'))/Number($(el).find('Nominal').text())
    if(date&&/^[A-Z]{3}$/.test(code)&&Number.isFinite(rate)&&rate>0)result[code]={rate,date}
  })
  return result
}
export async function exchangeRates(){
  if(Date.now()<expires)return rates
  const lists=await Promise.all(['weekly','daily'].map(async period=>{
    try{
      const res=await fetch('https://www.nbkr.kg/XML/'+period+'.xml',{signal:AbortSignal.timeout(10000)})
      if(res.ok)return parseRates(await res.text())
    }catch{}
    return {}
  }))
  rates=Object.assign({},...lists)
  expires=Date.now()+(rates.USD?3600000:60000)
  return rates
}
