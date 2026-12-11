// Return control between bounded PCM jobs, including older Android WebViews.
let channel;
const waiters = [];
export function yieldAudioWork() {
  if (globalThis.scheduler?.yield) return globalThis.scheduler.yield();
  if (typeof window === 'undefined' || typeof MessageChannel === 'undefined') {
    return new Promise(resolve => setTimeout(resolve, 0));
  }
  if (!channel) {
    channel = new MessageChannel();
    channel.port1.onmessage = () => waiters.shift()?.();
  }
  return new Promise(resolve => {
    waiters.push(resolve);
    channel.port2.postMessage(0);
  });
}


