#include <cstdio>
#include <cstdlib>
#include <vector>
#include <cstring>
#include "pwa.h"
#include "pwa_protocol.h"
#include "pwa_stream.h"
struct Writer{std::vector<uint8_t> data;template<class T>void put(T v){auto* p=reinterpret_cast<uint8_t*>(&v);data.insert(data.end(),p,p+sizeof(v));}};
void setup(pwa::Engine& e){
 Writer w;w.put<uint8_t>(1);w.put<uint32_t>(2);w.put<uint8_t>(5);w.put<uint16_t>(0);
 w.put<uint8_t>(6);w.put<uint32_t>(2);w.put<uint8_t>(0);w.put<uint8_t>(0);w.put<float>(317.2f);w.put<double>(0);
 w.put<uint8_t>(2);w.put<uint32_t>(2);w.put<uint16_t>(0);w.put<uint32_t>(1);w.put<uint16_t>(0);
 w.put<uint8_t>(10);w.put<uint32_t>(2);w.put<double>(.001);w.put<double>(0);w.put<double>(-1);
 std::string error;if(!pwa::decodeAndSubmit(e,w.data.data(),w.data.size(),error)){std::fprintf(stderr,"%s",error.c_str());std::abort();}
}
int main(){
 for(int rate:{44100,48000,96000}){pwa::Engine ref(rate),got(rate);setup(ref);setup(got);const int frames=pwa::kQ*1000;
  std::vector<float> a(frames*2),b(frames*2);ref.renderQuanta(a.data(),frames/pwa::kQ);pwa::StreamAdapter stream;
  const int sizes[]={192,192,240,1,127,256,511,960,1024,2048,4096,4410};int offset=0,k=0;
  while(offset<frames){int n=std::min(sizes[k++%(sizeof(sizes)/sizeof(sizes[0]))],frames-offset);stream.render(got,b.data()+2*offset,n);offset+=n;got.collectGarbage();}
  if(std::memcmp(a.data(),b.data(),a.size()*sizeof(float))){std::fprintf(stderr,"Discontinuity at %d Hz\n",rate);return 1;}
  std::printf("OK: mixed callback sizes at %d Hz, exact samples\n",rate);
 }
 for(int i=0;i<30;++i){pwa::Engine e(48000);setup(e);} // Stop while commands are still queued.
}
