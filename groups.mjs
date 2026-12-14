export function groupOptions(chats){
  return chats.filter(c=>c.isGroup&&c.id?.server==='g.us'&&c.id._serialized?.endsWith('@g.us')&&!c.isReadOnly&&!c.groupMetadata?.isParentGroup)
    .map(c=>({id:c.id._serialized,name:c.name||'Аталышы жок топ'}))
    .sort((a,b)=>a.name.localeCompare(b.name))
}
export async function recipient({group,phone},request){
  if(group!==undefined){
    if(typeof group!=='string'||!group.endsWith('@g.us'))throw Error()
    const match=(await request('groups')).find(g=>g.id===group)
    if(!match)throw Error()
    return {to:match.id,groupName:match.name}
  }
  if(typeof phone!=='string'||!/^\d{8,15}$/.test(phone))throw Error()
  return {to:await request('lookup',phone),phone}
}
