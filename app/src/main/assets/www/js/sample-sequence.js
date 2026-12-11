// Decent random excludes the previous position only with >2 round robins;
// true_random permits immediate repeats. Regular SFZ/Decent counters keep cycling.
export function nextSequencePosition(mode,length,state=0,random=Math.random){
 if(mode!=='random'&&mode!=='true_random')return{position:state%length+1,state:state+1};
 const exclude=mode==='random'&&length>2&&state>=1&&state<=length;
 let position=1+Math.floor(random()*(length-(exclude?1:0)));
 if(exclude&&position>=state)position++;
 return{position,state:position};
}


