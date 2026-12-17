const collection='projects/tender-cb6c2/databases/(default)/documents/tenders'
export async function saveTender(form,lot,email,password,key){
  if(!key||!email)throw Error('TenderFlow аккаунту жөндөлгөн эмес.')
  const sum=Number(form.sum.replace(/\s/g,'').replace(',','.'))
  if(!Number.isFinite(sum)||sum<0||!form.sum.trim())throw Error('Сумманы текшериңиз.')
  const data={id:form.number,org:form.org.trim(),name:form.name.trim(),executor:form.person.trim(),partnerCompany:form.company.trim(),date:form.date}
  if(Object.values(data).some(v=>!v))throw Error('Милдеттүү талааларды толтуруңуз.')
  const auth=await fetch('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key='+encodeURIComponent(key),{
    method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(20000),
    body:JSON.stringify({email,password,returnSecureToken:true})
  })
  const user=await auth.json()
  if(!auth.ok||!user.idToken||!user.localId||user.email?.toLowerCase()!==email.toLowerCase())
    throw Error(auth.status===429||user.error?.message?.includes('TOO_MANY_ATTEMPTS')?'Көп аракет болду. Бир аздан кийин кайталаңыз.':'TenderFlow аккаунтуна кирүү мүмкүн болгон жок. Сайттагы сырсөздү текшериңиз.')
  // A retry after a network timeout must never overwrite a record or add a second copy.
  const identity=JSON.stringify([user.localId,data.id,lot])
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(identity))
  const recordId=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')
  const fields={sum:{doubleValue:sum},paid:{integerValue:'0'},goppPaid:{booleanValue:false},goikPaid:{booleanValue:false},docs:{mapValue:{fields:{}}}}
  for(const [k,v] of Object.entries({...data,recordId,ownerUid:user.localId,gopp:form.gopp.trim(),goik:form.goik.trim()}))fields[k]={stringValue:v}
  const result=await fetch('https://firestore.googleapis.com/v1/'+collection+'?documentId='+recordId,{
    method:'POST',signal:AbortSignal.timeout(20000),headers:{'Content-Type':'application/json',Authorization:'Bearer '+user.idToken},
    body:JSON.stringify({fields})
  })
  if(result.status===409)throw Error('Бул лот ушул аккаунттан мурда кошулган. Базадан текшериңиз.')
  if(result.status===403)throw Error('Бул аккаунтка Firebase жазууга уруксат берген жок.')
  if(!result.ok||(await result.json()).name!==collection+'/'+recordId)throw Error('Сакталганы ырасталган жок. Базадан текшериңиз.')
}
