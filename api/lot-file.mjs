import {resolveOrder} from '../resolve-order.mjs'
import {sendLotFile} from '../lots.mjs'
export default async function handler(req,res){
  const order=resolveOrder(req.query)
  if(!order||!/^\d+$/.test(req.query.file))return res.status(400).end()
  try{await sendLotFile(order,req.query.lot??null,req.query.file,res)}
  catch{if(!res.headersSent)res.status(502).end('File unavailable');else res.destroy()}
}
