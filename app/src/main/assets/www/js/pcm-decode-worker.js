import {decodePcmWave} from './pcm-wave.js';

self.onmessage = async ({data:{id,blob}}) => {
  try {
    const buffer = decodePcmWave(await blob.arrayBuffer(), (count,length,sampleRate) => {
      const planes = Array.from({length:count}, () => new Float32Array(length));
      return {planes,sampleRate,getChannelData:channel=>planes[channel]};
    });
    if (!buffer) { self.postMessage({id}); return; }
    self.postMessage({id,planes:buffer.planes,sampleRate:buffer.sampleRate},
      buffer.planes.map(plane=>plane.buffer));
  } catch (error) { self.postMessage({id,error:error.message}); }
};


