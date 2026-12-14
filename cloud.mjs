import {createServer} from 'node:http'
import {timingSafeEqual,createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {start} from './feed.mjs'

const password=process.env.WA_ADMIN_PASSWORD
const domain=process.env.RAILWAY_PUBLIC_DOMAIN
if(!domain||!password||password.length<24)throw Error('Configure RAILWAY_PUBLIC_DOMAIN and WA_ADMIN_PASSWORD (24+ characters)')
const digest=s=>createHash('sha256').update(s).digest()
const expected=digest('Basic '+Buffer.from('admin:'+password).toString('base64'))
delete process.env.WA_ADMIN_PASSWORD
const routes=new Map()
const httpServer=createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Frame-Options','DENY')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'")
  try{
    const path=new URL(req.url,'http://localhost').pathname
    if(path==='/health')return res.end('ok')
    if(req.headers.host!==domain||req.headers['x-forwarded-proto']!=='https'){
      res.writeHead(403);return res.end()
    }
    if(!timingSafeEqual(expected,digest(req.headers.authorization||''))){
      res.writeHead(401,{'WWW-Authenticate':'Basic realm="Aman Tender"'});return res.end('Login required')
    }
    if(routes.has(path))return await routes.get(path)(req,res)
    if(path==='/'||path==='/index.html'){
      res.setHeader('Content-Type','text/html;charset=utf-8')
      return res.end(readFileSync('dist/index.html','utf8').replace('<html ','<html data-cloud="true" '))
    }
    if(/^\/assets\/[a-zA-Z0-9_-]+\.(js|css)$/.test(path)){
      res.setHeader('Content-Type',path.endsWith('.js')?'text/javascript':'text/css')
      return res.end(readFileSync('dist'+path))
    }
    res.writeHead(404);res.end()
  }catch{if(!res.headersSent)res.writeHead(500);res.end()}
})
start({httpServer,cloudOrigin:'https://'+domain,middlewares:{use:(path,handler)=>routes.set(path,handler)}})
httpServer.listen(Number(process.env.PORT||8080),'0.0.0.0')
process.once('SIGTERM',()=>{httpServer.close();setTimeout(()=>process.exit(),6000).unref()})
