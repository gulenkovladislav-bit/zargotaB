// Original deterministic instrumental tension loop; no downloaded samples.
const fs=require('node:fs');
const rate=24000,bpm=104,beat=60/bpm,bars=16,seconds=bars*4*beat,n=Math.round(seconds*rate),left=new Float32Array(n),right=new Float32Array(n);let seed=104;
const noise=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2147483648-1);
function add(at,duration,fn,pan=0){const start=Math.round(at*rate),len=Math.round(duration*rate),l=Math.sqrt((1-pan)/2),r=Math.sqrt((1+pan)/2);for(let i=0;i<len;i++){const t=i/rate,v=fn(t,i,len),j=(start+i)%n;left[j]+=v*l;right[j]+=v*r;}}
// Muted bowed ostinato, a low pedal, offbeat skin drums and dry ticking accents.
const pitches=[146.832,146.832,155.563,146.832,130.813,146.832,155.563,138.591];
for(let b=0;b<bars*4;b++){
 add(b*beat,.48,(t)=>Math.sin(2*Math.PI*(48*t+2*(1-Math.exp(-t*24))))*Math.exp(-t*10)*.22);
 if(b%4===2||b%8===7)add(b*beat+beat*.5,.23,t=>(Math.sin(2*Math.PI*116*t)*.14+noise()*.045)*Math.exp(-t*19),.2);
 for(let h=0;h<2;h++){
  const f=pitches[(b*2+h)%8],gain=b%16>11?.075:.06;
  add((b+h*.5)*beat,beat*.43,(t,i,len)=>{const env=Math.min(1,t/.012)*Math.pow(1-i/len,1.8),phase=2*Math.PI*f*t;return (Math.sin(phase)+.3*Math.sin(phase*2+.03)+.12*Math.sin(phase*3))*env*gain;},h?-.25:.25);
  add((b+h*.5)*beat,.055,t=>noise()*Math.exp(-t*85)*.025,h?-.4:.4);
 }
}
for(let i=0;i<n;i++){const t=i/rate,env=.75+.25*Math.sin(2*Math.PI*t/(beat*16));const drone=(Math.sin(2*Math.PI*73.125*t)+.28*Math.sin(2*Math.PI*77.1875*t))*.028*env;left[i]+=drone;right[i]+=drone;}
// Short room reflections wrap around the loop, without a click at the seam.
for(const channel of [left,right]){const dry=channel.slice();for(const [sec,gain] of [[.073,.12],[.137,.075],[.221,.04]]){const delay=Math.round(sec*rate);for(let i=0;i<n;i++)channel[(i+delay)%n]+=dry[i]*gain;}}
let peak=0;for(let i=0;i<n;i++)peak=Math.max(peak,Math.abs(left[i]),Math.abs(right[i]));const gain=.64/peak,pcm=Buffer.alloc(n*4);let energy=0;
for(let i=0;i<n;i++){const edge=Math.min(1,i/120,(n-1-i)/120);for(let c=0;c<2;c++){const v=(c?right[i]:left[i])*gain*edge;energy+=v*v;pcm.writeInt16LE(Math.round(v*32767),i*4+c*2);}}
const header=Buffer.alloc(44);header.write('RIFF');header.writeUInt32LE(pcm.length+36,4);header.write('WAVEfmt ',8);header.writeUInt32LE(16,16);header.writeUInt16LE(1,20);header.writeUInt16LE(2,22);header.writeUInt32LE(rate,24);header.writeUInt32LE(rate*4,28);header.writeUInt16LE(4,32);header.writeUInt16LE(16,34);header.write('data',36);header.writeUInt32LE(pcm.length,40);
const out='assets/stories/audio/esteros/route-v1/reeds-tension-loop.wav';fs.writeFileSync(out,Buffer.concat([header,pcm]));fs.writeFileSync(out.replace('.wav','.source.json'),JSON.stringify({type:'original-procedural-score',generator:'scripts/build-reeds-tension.cjs',bpm,bars,duration:n/rate,peak:.64,rms:Math.sqrt(energy/(n*2)),samples:'none',description:'Muted low ostinato, pedal, skin-like percussion and dry offbeats; encounter loop.'},null,2)+'\n');console.log(out,seconds.toFixed(2)+'s');
