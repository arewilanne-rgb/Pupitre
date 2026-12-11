const disposed=new WeakSet();
export function disposeDspNode(node){
 if(!node||disposed.has(node))return;
 if(node.port){disposed.add(node);try{node.port.postMessage('dispose');}catch(_){}try{node.port.close();}catch(_){}}
 try{node.disconnect();}catch(_){}
}


