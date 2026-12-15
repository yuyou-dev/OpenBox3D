import {capabilities} from '../src/agent/capabilities.js';
import {INTEROP_CAPABILITIES} from '../src/interop/capabilities.js';
export function registerInteropApi(server){server.middlewares.use((req,res,next)=>{
 if(req.method!=='GET'||req.url!=='/api/interop/capabilities')return next();
 res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({...INTEROP_CAPABILITIES,layers:capabilities({domain:'layers'}).kinds}));
});}
