// Compare the live two-worker tail with the synchronous convolution, and close
// an engine with FFT jobs pending. This is a host test, not an Android benchmark.
#include <chrono>
#include <thread>
#include <cstdio>
#include <cstdlib>
#include "pwa.h"
#include "pwa_internal.h"
#include "pwa_protocol.h"
struct Writer {
 std::vector<uint8_t> data;
 template<class T> void put(T v){const auto* b=reinterpret_cast<const uint8_t*>(&v);data.insert(data.end(),b,b+sizeof(T));}
 void create(uint32_t id,uint8_t type){put<uint8_t>(1);put(id);put(type);put<uint16_t>(0);}
 void connect(uint32_t src,uint32_t dst){put<uint8_t>(2);put(src);put<uint16_t>(0);put(dst);put<uint16_t>(0);}
 void buffer(uint32_t id,int length,bool ir){
  put<uint8_t>(13);put(id);put<uint16_t>(2);put<uint32_t>(length);put<double>(48000);put<uint8_t>(1);
  uint32_t seed=13579;
  for(int c=0;c<2;c++)for(int i=0;i<length;i++){seed=seed*1664525u+1013904223u;const float n=float(int(seed>>8)-8388608)/8388608.f;
   put<float>(ir?n*.005f*std::exp(-float(i)/20000.f):.15f*std::sin(float(i)*(.07f+.01f*c)));}
 }
 void set(uint32_t node,uint32_t buffer){put<uint8_t>(8);put(node);put(buffer);put<uint8_t>(0);}
};
void setup(pwa::Engine& e){
 Writer w;w.buffer(1,96000,true);w.buffer(2,48000,false);w.create(2,2);w.set(2,2);
 for(uint32_t id:{3,4}){w.create(id,11);w.set(id,1);w.connect(2,id);w.connect(id,1);}
 w.put<uint8_t>(10);w.put<uint32_t>(2);w.put<double>(0);w.put<double>(0);w.put<double>(-1);
 std::string error;if(!pwa::decodeAndSubmit(e,w.data.data(),w.data.size(),error)){std::fprintf(stderr,"%s\n",error.c_str());std::abort();}
}
int main(){
 constexpr int quanta=1400;std::vector<float> reference(quanta*pwa::kQ*2),actual(reference.size());
 pwa::gConvolverSync=true;{pwa::Engine e(48000);setup(e);e.renderQuanta(reference.data(),quanta);}
 pwa::gConvolverSync=false;
 {pwa::Engine e(48000);setup(e);const auto start=std::chrono::steady_clock::now();
  for(int i=0;i<quanta;i++){
   e.renderQuanta(actual.data()+i*pwa::kQ*2,1);e.collectGarbage();
   std::this_thread::sleep_until(start+std::chrono::nanoseconds(int64_t(i+1)*pwa::kQ*1000000000LL/48000));
  }
  if(e.stats.convolutionLate.load()){std::fprintf(stderr,"Late convolution blocks: %d\n",e.stats.convolutionLate.load());return 1;}
 }
 if(std::memcmp(reference.data(),actual.data(),actual.size()*sizeof(float))){std::fprintf(stderr,"Async sample mismatch\n");return 1;}
 std::puts("OK: two stereo convolvers, 96000-frame IR, async and sync samples identical, zero late blocks (host)");
 for(int i=0;i<12;i++){pwa::Engine e(48000);setup(e);float out[pwa::kQ*2];for(int q=0;q<65;q++)e.renderQuanta(out,1);}
 std::puts("OK: stopped 12 engines with tail jobs submitted");
}


