// Legacy module kept importable for old integrations; the synthetic colour is removed.
export const colorDb=()=>0;
export function adaptedColor(){return{set(){},info:()=>({value:.5,nodes:0,lowDb:0,highDb:0,removed:true}),dispose(){}};}


