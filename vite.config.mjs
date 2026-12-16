import {baseFill} from './base-fill.mjs'
import {start} from './feed.mjs'
function setup(server){server.middlewares.use("/api/base-fill",baseFill);return start(server)}
export default {
  server:{watch:{ignored:['**/.feed/**']}},
  plugins:[{name:'orders', configureServer:setup,configurePreviewServer:setup}]
}
