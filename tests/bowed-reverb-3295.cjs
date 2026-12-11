const path = require('path');
process.env.PWA_RESULTS = path.resolve(__dirname, '../reports/bowed-3.29.5/native-late-ir.json');
process.env.SECONDS = '1';
process.env.ADHOC = `async (ctx, output) => {
 const F = await import('/js/dfx-runtime.js');
 const graph = F.createDecentFx(ctx, output, [{type:'conv',mix:.75}], [], [], {});
 const ir = ctx.createBuffer(1, 14400, ctx.sampleRate);
 ir.getChannelData(0)[5760] = .5;
 graph.attachImpulse(0, ir);
 const source = ctx.createBufferSource(), wave = ctx.createBuffer(1, 4800, ctx.sampleRate);
 for (let i = 0; i < wave.length; i++) wave.getChannelData(0)[i] = .05 * Math.sin(i * .08);
 source.buffer = wave; source.connect(graph.input); source.start(0); source.stop(.08);
}`;
require('./native-engine-parity-browser.cjs');


