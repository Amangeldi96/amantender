import {start} from './feed.mjs'
export default {
  server:{watch:{ignored:['**/.feed/**']}},
  plugins:[{name:'orders', configureServer:start,configurePreviewServer:start}]
}
