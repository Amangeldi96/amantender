let opening
function database(){
  if(!opening)opening=new Promise((resolve,reject)=>{
    const req=indexedDB.open('aman-private',1)
    req.onupgradeneeded=()=>{
      for(const name of ['files','drafts','profile'])req.result.createObjectStore(name,{keyPath:'id'})
    }
    req.onerror=()=>reject(req.error)
    req.onsuccess=()=>resolve(req.result)
  }).catch(e=>{opening=null;throw e})
  return opening
}
export async function local(table,op,value){
  const db=await database()
  return new Promise((resolve,reject)=>{
    const tx=db.transaction(table,op==='getAll'?'readonly':'readwrite')
    const store=tx.objectStore(table)
    const request=op==='getAll'?store.getAll():store[op](value)
    tx.oncomplete=()=>resolve(request.result)
    tx.onabort=()=>reject(tx.error)
  })
}
export function download(blob,name){
  const url=URL.createObjectURL(blob)
  const link=document.createElement('a')
  link.href=url
  link.download=name
  link.click()
  setTimeout(()=>URL.revokeObjectURL(url),30000)
}
