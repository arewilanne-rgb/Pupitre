import { mappedAmplitude, DECENT_CURVES } from './app/src/main/assets/www/js/mapped-envelope.js'
import { retireTake, slidePlan } from './app/src/main/assets/www/js/connected-notes.js'
const spec = {delay:0, attack:.01, hold:0, decay:0, sustain:1,
  release:.4, curves:DECENT_CURVES, linearRelease:false}
const fake = () => ({cancelAndHoldAtTime(){}, setValueAtTime(){},
  linearRampToValueAtTime(){}, setTargetAtTime(){}})
for (const live of [false,true]) {
  const env = mappedAmplitude({currentTime:0},fake(),spec,
    {start:0,gate:live?120:1,peak:1})
  if (live) env.release(1)
  const v=env.valueAt(1.2)
  console.log(live?'clavier':'partition',v,20*Math.log10(v),'dB')
}
let stop
const old={out:{gain:fake()}, joinLevel:()=>1,
  mappedSources:[{stop(t){stop=t}}], end:1.02}
retireTake(old,1,.12,u=>u,null)
console.log('arrêt',stop,'gain entrant en dB',20*Math.log10((stop-1)/.12))
for (const interval of [4,5]) console.log(interval,slidePlan('port',interval,.45,.5))
