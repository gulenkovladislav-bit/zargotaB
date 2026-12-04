// Browser media boundaries only; stage choreography and film controller are real.
globalThis.AbortController=class{constructor(){this.signal={};}abort(){this.signal.aborted=true;}};
globalThis.Image=class{set src(value){Promise.resolve().then(()=>this.onload?.());}};
globalThis.fetch=async url=>({ok:true,arrayBuffer:async()=>({duration:url.endsWith('loop.wav')?1.45170068:9})});
window.AudioContext=class{
 constructor(){this.destination={};this.at=performance.now();this.frozen=0;this.running=false;}
 get currentTime(){return this.frozen+(this.running?(performance.now()-this.at)/1000:0);}
 resume(){if(!this.running){this.at=performance.now();this.running=true;}return Promise.resolve();}
 suspend(){this.frozen=this.currentTime;this.running=false;return Promise.resolve();}
 close(){return this.suspend();}
 createGain(){return {gain:{value:0,cancelScheduledValues(){},setTargetAtTime(){}},connect(){}};}
 decodeAudioData(data){return Promise.resolve(data);}
 createBufferSource(){return {connect(){},start(){},stop(){}};}
};

window.localStorage={data:{},getItem(k){return this.data[k]||null;},setItem(k,v){this.data[k]=v;}};
