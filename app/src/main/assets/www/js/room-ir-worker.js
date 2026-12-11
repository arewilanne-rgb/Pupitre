import {computeIR,computeSpaceIR} from './room-ir-data.js';
self.onmessage=e=>{const{id,kind,rate,args}=e.data;try{const data=kind==='common'?computeIR(rate,...args):computeSpaceIR(rate,args[1],args[0]);self.postMessage({id,data},data.map(x=>x.buffer));}catch(error){self.postMessage({id,error:error.message});}};


