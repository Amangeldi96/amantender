import {resolveOrder} from '../resolve-order.mjs'
import {details} from '../details.mjs'
import {lotDetails} from '../lots.mjs'
export default async function handler(req,res){
  const order=resolveOrder(req.query)
  if(!order)return res.status(400).json({})
  const {lot}=req.query
  try{
    const data=await details(order)
    if(lot!==undefined&&!data.blocks.some(b=>b.lot===lot))return res.status(404).json({})
    res.json(lot===undefined?data:await lotDetails(order,lot))
  }catch{res.status(502).json({})}
}
