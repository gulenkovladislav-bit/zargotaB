// Decode existing/CC0 source files in Edge, trim and peak-limit quiet scene cues.
const fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright');
(async()=>{const b=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});try{
 const p=await b.newPage();await p.goto('about:blank');
 for(const [src,out,start,duration,peak] of [
  ['assets/stories/audio/esteros/route-v1/whispers-source.mp3','whispers.wav',4,32,.22],
  ['assets/stories/audio/Bushes1.mp3','reeds-rush.wav',0,1.4,.24]
 ]){const result=await p.evaluate(async({base64,start,duration,peak})=>{
  const bytes=Uint8Array.from(atob(base64),c=>c.charCodeAt(0));const ctx=new AudioContext();const a=await ctx.decodeAudioData(bytes.buffer);const rate=22050,n=Math.floor(Math.min(duration,a.duration-start)*rate),values=new Float32Array(n);let max=0;
  for(let i=0;i<n;i++){const index=Math.min(a.length-1,Math.floor((start+i/rate)*a.sampleRate));let v=0;for(let c=0;c<a.numberOfChannels;c++)v+=a.getChannelData(c)[index]/a.numberOfChannels;values[i]=v;max=Math.max(max,Math.abs(v));}
  const data=new Uint8Array(n*2),view=new DataView(data.buffer);for(let i=0;i<n;i++){const fade=Math.min(1,i/(rate*.08),(n-1-i)/(rate*.3));view.setInt16(i*2,Math.round(values[i]*Math.min(1,peak/(max||1))*fade*32767),true);}
  let str='';for(let i=0;i<data.length;i+=8192)str+=String.fromCharCode(...data.subarray(i,i+8192));await ctx.close();return {pcm:btoa(str),rate,max,seconds:n/rate};
 },{base64:fs.readFileSync(src).toString('base64'),start,duration,peak});
 const pcm=Buffer.from(result.pcm,'base64'),header=Buffer.alloc(44);header.write('RIFF');header.writeUInt32LE(pcm.length+36,4);header.write('WAVEfmt ',8);header.writeUInt32LE(16,16);header.writeUInt16LE(1,20);header.writeUInt16LE(1,22);header.writeUInt32LE(result.rate,24);header.writeUInt32LE(result.rate*2,28);header.writeUInt16LE(2,32);header.writeUInt16LE(16,34);header.write('data',36);header.writeUInt32LE(pcm.length,40);fs.writeFileSync(path.join('assets/stories/audio/esteros/route-v1',out),Buffer.concat([header,pcm]));console.log(out,result.seconds+' seconds, peak <= '+peak);
 }
}finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
