import {load} from 'cheerio'

// Issyk-Kul, Naryn, Talas, Chuy and Bishkek in both portals' region selector.
const allowed=['4949','5764','6802','6940','7402']
export async function regionalSearch(html,base,cookie,signal){
  const $=load(html)
  const form=$('form.extended-search')
  const submit=form.find('button[type=submit],a.SearchGo').attr('id')
  const options=form.find('input[name="tv1:ate"]')
  if(!submit||!allowed.every(id=>options.is('[value="'+id+'"]')))throw Error('Region selector changed')
  const body=new URLSearchParams(form.serialize())
  body.delete('tv1:ate')
  for(const id of allowed)body.append('tv1:ate',id)
  body.set(submit,submit)
  const url=new URL(form.attr('action'),base)
  if(url.origin!==new URL(base).origin)throw Error('Unexpected form')
  let res=await fetch(url,{method:'POST',body,signal,headers:{cookie},redirect:'manual'})
  if(res.status===302)res=await fetch(url,{signal,headers:{cookie},redirect:'error'})
  if(!res.ok)throw Error(String(res.status)+' '+res.headers.get('location'))
  const result=await res.text()
  const checked=load(result)('input[name="tv1:ate"][checked]').map((_,n)=>n.attribs.value).get()
  if(checked.length!==allowed.length||!allowed.every(id=>checked.includes(id)))throw Error('Filter not confirmed: '+checked)
  return result
}


