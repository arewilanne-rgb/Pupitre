// Shared AudioBuffers count once across the full/stream-head caches. PCM and eviction policy are unchanged.
export class PcmCacheLedger {
 constructor(){this.bytes=0;this.refs=new Map();}
 retain(v){const b=v?.buf;if(!b)return;const n=this.refs.get(b)||0;if(!n)this.bytes+=b.length*b.numberOfChannels*4;this.refs.set(b,n+1);}
 release(v){const b=v?.buf;if(!b)return;const n=this.refs.get(b);if(n===1){this.bytes-=b.length*b.numberOfChannels*4;this.refs.delete(b);}else if(n>1)this.refs.set(b,n-1);}
 createCache(){const ledger=this;return new class extends Map {set(k,v){ledger.release(super.get(k));super.set(k,v);ledger.retain(v);return this;}delete(k){if(!super.has(k))return false;ledger.release(super.get(k));return super.delete(k);}clear(){for(const v of super.values())ledger.release(v);super.clear();}};}
}


