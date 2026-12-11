#include <cassert>
#include <cstdio>
#include "pwa_output_buffer.h"
int main(){
 using pwa::OutputBufferPlan;using pwa::OutputBufferRecovery;
 for(int rate:{44100,48000,96000})for(int burst:{192,240,960})for(double hint:{.016,.032,.1,.17}){
  const OutputBufferPlan p(hint);
  assert(p.stable()==(hint>=.04));assert(p.initialFrames(rate,burst)%burst==0);
  assert(p.initialFrames(rate,burst)>=int(hint*rate));
  assert(p.capacityFrames(rate,burst)>=p.initialFrames(rate,burst));
  OutputBufferRecovery r;int size=p.initialFrames(rate,burst),capacity=p.capacityFrames(rate,burst);
  r.recommend(0,0,size,capacity,rate,burst,p);
  for(int n=1;n<=50;n++){
   const auto at=int64_t(n)*500000000LL;int next=r.recommend(n*4,at,size,capacity,rate,burst,p);
   assert(next>=size&&next<=capacity);
   if(next>size){assert(next%burst==0);r.resized(size,next,0,at);assert(r.recovering(at));size=next;}
  }
  assert(size==capacity);assert(r.adjustments>0&&r.adjustments<=8);assert(!r.recovering(30000000000LL));
 }
 const OutputBufferPlan p(.1);OutputBufferRecovery clamped;
 assert(clamped.recommend(0,0,384,384,48000,192,p)==384);
 assert(clamped.recommend(15,500000000,384,384,48000,192,p)==384);
 assert(!clamped.recovering(500000000));
 OutputBufferRecovery refused;refused.recommend(0,0,4800,14400,48000,192,p);
 int requested=refused.recommend(2,500000000,4800,14400,48000,192,p);assert(requested>4800);
 refused.resized(4800,4800,-1,500000000);assert(!refused.recovering(500000000));
 assert(refused.recommend(10,1500000000,4800,14400,48000,192,p)==4800);
 OutputBufferRecovery cooldown;cooldown.recommend(0,0,4800,14400,48000,192,p);
 int next=cooldown.recommend(1,500000000,4800,14400,48000,192,p);cooldown.resized(4800,next,0,500000000);
 assert(cooldown.recommend(3,750000000,next,14400,48000,192,p)==next);
 assert(cooldown.recommend(-1,1000000000,next,14400,48000,192,p)==next);
 assert(cooldown.recommend(0,1500000000,next,14400,48000,192,p)==next);
 assert(!cooldown.recovering(2500000000));
 const OutputBufferPlan live(.032);assert(!live.stable());assert(live.initialFrames(48000,192)==1536);
 std::puts("OK: 36 rate/burst/mode combinations including 32 ms live, capacity bounds, finite recovery, refused growth, unsupported/reset counters and cooldown");
}


