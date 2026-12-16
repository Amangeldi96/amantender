import {specification,exchangeRates} from '../technical.mjs'
import {market} from '../market.mjs'
import {ai} from '../ai.mjs'

// Material estimate for the hosted site and the Telegram Mini App. Same actions as /api/ai on the PC server,
// limited to the estimate so the hosted site cannot change WhatsApp or AI settings.
let helper
export default async function handler(req,res){
  res.setHeader('Cache-Control','no-store')
  const host=req.headers.host
  if(req.method!=='POST'||req.headers['x-tender']!=='1'||req.headers.origin!=='https://'+host)return res.status(403).json({})
  if(!process.env.OPENAI_API_KEY)return res.status(503).json({error:'OPENAI_API_KEY'})
  try{
    let body=''
    req.setEncoding('utf8')
    for await(const chunk of req){body+=chunk;if(body.length>32000)throw Error()}
    const command=body?JSON.parse(body):req.body
    helper||=ai('/tmp/aman-tender')
    if(command.action==='rates')return res.json(await exchangeRates())
    if(command.action==='technicalItems')return res.json(await specification(command.file,helper.extractSpec))
    if(command.action==='explainMaterials'){
      if(typeof command.source!=='string'||!command.source.trim())throw Error()
      return res.json({summary:await helper.explain(command.source)})
    }
    if(command.action!=='market')throw Error()
    if(!command.stream)return res.json(await market(command.rows))
    res.setHeader('Content-Type','application/x-ndjson')
    const emit=event=>{if(!res.destroyed)res.write(JSON.stringify(event)+'\n')}
    try{emit(await market(command.rows,offer=>emit({offer})))}catch{emit({partial:true})}
    res.end()
  }catch{if(!res.headersSent)res.status(400).json({});else res.end()}
}
