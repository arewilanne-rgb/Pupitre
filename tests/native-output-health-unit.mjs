import test from 'node:test';
import assert from 'node:assert/strict';
import {RepeatedNativeFaults} from '../app/src/main/assets/www/js/native-output-health.js';
test('one burst and old cumulative convolution faults never cause ongoing-overload failure',()=>{
 const g=new RepeatedNativeFaults(3);g.observe(0,0);
 for(let t=25;t<30000;t+=25)assert.equal(g.observe(t>=250?8:0,t),false);
});
test('widely separated new faults do not accumulate into a permanent failure',()=>{
 const g=new RepeatedNativeFaults(3);g.observe(0,0);
 for(let t=25;t<30000;t+=25)assert.equal(g.observe(Math.floor(t/3000),t),false);
});
test('three consecutive faulty intervals still stop a persistent overload',()=>{
 for(const minimum of [3,10]){const g=new RepeatedNativeFaults(minimum);g.observe(0,0);assert.equal(g.observe(4,250),false);assert.equal(g.observe(8,500),false);assert.equal(g.observe(12,750),true);}
});
test('counter resets and observation gaps cannot manufacture consecutive bad intervals',()=>{
 const g=new RepeatedNativeFaults(3);g.observe(0,0);g.observe(2,250);g.observe(4,500);
 assert.equal(g.observe(0,750),false);assert.equal(g.observe(20,20000),false);assert.equal(g.observe(20,20250),false);
});
test('unavailable counters and out of order wall clocks remain safe',()=>{
 const g=new RepeatedNativeFaults(3);assert.equal(g.observe(-1,0),false);assert.equal(g.observe(undefined,250),false);g.observe(0,500);assert.equal(g.observe(3,250),false);
});


