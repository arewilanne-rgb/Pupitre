import {generateStudioIR} from './studio-ir-data.js';
self.onmessage=e=>{const {id,rate,p}=e.data;try{const data=generateStudioIR(rate,p);self.postMessage({id,data},data.map(d=>d.buffer));}catch(error){self.postMessage({id,error:error.message});}};


