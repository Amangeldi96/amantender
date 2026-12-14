import {portals} from './procurement.mjs'
export function resolveOrder(query){
  const {number,host}=query
  if(typeof number!=='string'||!/^\d{12,16}$/.test(number)||!portals.includes(host))return null
  return {host,number,url:'https://'+host+'/popp/view/order/view.xhtml?id='+number.slice(6)}
}
