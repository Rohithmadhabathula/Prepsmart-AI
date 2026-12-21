const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync(require('node:path').join(__dirname,'../ppt-upgrade.js'),'utf8');
const ctx={};vm.createContext(ctx);vm.runInContext(src.slice(src.indexOf('function pptPitch('),src.indexOf('function pptFreshMetrics(')),ctx);
const errors=[];
for(const rate of [44100,48000])for(const hz of [90,120,180,220,300,400]){
 const samples=Float32Array.from({length:2048},(_,i)=>.3*Math.sin(2*Math.PI*hz*i/rate));
 const got=ctx.pptPitch(samples,rate);assert(got!==null);errors.push(Math.abs(got-hz)/hz);
}
assert.equal(ctx.pptPitch(new Float32Array(2048),48000),null);
const mean=errors.reduce((a,b)=>a+b,0)/errors.length,max=Math.max(...errors);
console.log('Pitch benchmark: '+errors.length+' synthetic tones, mean relative error '+(mean*100).toFixed(2)+'%, max '+(max*100).toFixed(2)+'%; silence rejected');
assert(max<.03);
