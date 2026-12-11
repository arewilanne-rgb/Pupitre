import {analyseSustain,makeSustainLoop} from './performance-buffer-data.js';
self.onmessage=({data:{id,rate,planes}})=>{
 try{const info=analyseSustain(rate,planes),loop=makeSustainLoop(rate,planes,info);self.postMessage({id,info,loop},loop?loop.planes.map(d=>d.buffer):[]);}
 catch(e){self.postMessage({id,error:e.message});}
};


