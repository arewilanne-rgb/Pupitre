// 3.29.39 : compléments pour les WebView Android anciennes (Chromium < 98), chargés avant les modules.
// Chaque complément n'est posé que si la fonction manque : sans effet sur une WebView à jour.
(function(){
  'use strict';
  function def(o,k,v){if(!(k in o))Object.defineProperty(o,k,{value:v,writable:true,configurable:true,enumerable:false});}
  function findLast(fn,self){for(var i=this.length-1;i>=0;i--)if(fn.call(self,this[i],i,this))return this[i];}
  function findLastIndex(fn,self){for(var i=this.length-1;i>=0;i--)if(fn.call(self,this[i],i,this))return i;return -1;}
  function at(n){n=Math.trunc(n)||0;if(n<0)n+=this.length;return n<0||n>=this.length?undefined:this[n];}
  var typed=Object.getPrototypeOf(Int8Array.prototype);
  [Array.prototype,typed].forEach(function(p){def(p,'findLast',findLast);def(p,'findLastIndex',findLastIndex);def(p,'at',at);});
  def(String.prototype,'at',at);
  // Les projets sont des données JSON : une copie JSON suffit (les dates et tableaux typés n'y figurent pas).
  if(typeof globalThis.structuredClone!=='function')globalThis.structuredClone=function(v){return v===undefined?undefined:JSON.parse(JSON.stringify(v));};
})();


