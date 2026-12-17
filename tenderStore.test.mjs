import test from 'node:test'
import assert from 'node:assert/strict'
import {saveTender} from './src/tenderStore.mjs'
test('TenderFlow uses authenticated owner, refuses wrong account, and prevents repeated imports',async t=>{
  const email='test@example.org'
  let account='other@example.org'
  const docs=new Map()
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    if(url.startsWith('https://identitytoolkit.googleapis.com/'))return Response.json({localId:'example',email:account,idToken:'mock'})
    assert.equal(options.headers.Authorization,'Bearer mock')
    const {fields}=JSON.parse(options.body)
    assert.equal(fields.ownerUid.stringValue,'example')
    assert.equal(fields.sum.doubleValue,5000000)
    assert.equal(fields.executor.stringValue,'Test')
    assert.equal(fields.partnerCompany.stringValue,'Company')
    assert.ok(!options.body.includes('mock-password'))
    const id=new URL(url).searchParams.get('documentId')
    assert.equal(fields.recordId.stringValue,id)
    if(docs.has(id))return Response.json({},{status:409})
    docs.set(id,fields)
    return Response.json({name:'projects/tender-cb6c2/databases/(default)/documents/tenders/'+id})
  })
  const save=lot=>saveTender({number:'261217638752098',name:lot,org:'City',person:'Test',company:'Company',sum:'5 000 000',date:'2026-12-22',gopp:'100000',goik:'250000'},lot,email,'mock-password','mock-key')
  await assert.rejects(save('L001'),/кирүү/)
  assert.equal(docs.size,0)
  account=email
  await save('L001')
  await assert.rejects(save('L001'),/мурда/)
  await save('L002')
  assert.equal(docs.size,2)
})
