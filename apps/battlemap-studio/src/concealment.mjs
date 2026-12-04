// Prepare a single fog bank in map coordinates. Its colour never comes from
// the artwork. RG stores total cover before/after a reveal and BA stores the
// part of each cover painted with the coastal bank style.
import {createCanvas, maskSize} from './masks.mjs';

import {isConcealment} from './live-effects.mjs';
export {isConcealment};
const FADE_MS = 620;
const masks = new WeakMap();
const coastalMasks = new WeakMap();

function readCoverage(source, coastalFringe=false) {
  const cache = coastalFringe ? coastalMasks : masks;
  let result = cache.get(source);
  if (result) return result;
  const {width, height} = maskSize(source.width, source.height, 1024);
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  if (coastalFringe) {
    // Only coastal banks gather a little low-hanging vapour beyond the main
    // silhouette. Keep the solid mask on top, and protect opened zones using
    // their original masks when closed banks overlap a reveal.
    ctx.filter = 'blur(' + Math.max(.8, Math.min(width,height) * .0055) + 'px)';
    ctx.globalAlpha = .53;
    ctx.drawImage(source, 0, 0, width, height);
    ctx.filter = 'none';
    ctx.globalAlpha = 1;
  }
  ctx.drawImage(source, 0, 0, width, height);
  const pixels = ctx.getImageData(0, 0, width, height).data;
  const alpha = new Uint8Array(width * height);
  let x0=width, y0=height, x1=0, y1=0;
  for (let y=0; y<height; y++) {
    let first=width, last=-1;
    for (let x=0, i=y*width; x<width; x++, i++) {
      alpha[i] = pixels[i*4+3];
      if (alpha[i]) { first=Math.min(first,x); last=x; }
    }
    if (last>=first) { x0=Math.min(x0,first); x1=Math.max(x1,last+1); y0=Math.min(y0,y); y1=y+1; }
  }
  result = {width,height,alpha,x0,x1,y0,y1};
  cache.set(source, result);
  return result;
}

function addZone(group, mask, closed) {
  const {alpha,width,x0,x1,y0,y1} = mask;
  for (let y=y0;y<y1;y++) {
    const end=y*width+x1;
    for (let i=y*width+x0;i<end;i++) {
      group[i] = closed ? Math.min(255,group[i]+alpha[i]) : Math.max(group[i],alpha[i]);
    }
  }
}

// Sample a repeatable value-noise lattice for the Canvas2D still, sharing the
// wind axis and density ramp of the moving player shader.
const grain=Float32Array.from({length:4096},(_,i)=>{
  let n=Math.imul(i+8941,1597334677);
  n=Math.imul(n^(n>>>15),2246822519);
  return ((n^(n>>>16))>>>0)/4294967296;
});
function valueNoise(x,y) {
  const i=Math.floor(x), j=Math.floor(y);
  let u=x-i,v=y-j;u=u*u*(3-2*u);v=v*v*(3-2*v);
  const idx=(a,b)=>((b&63)<<6)+(a&63);
  const a=grain[idx(i,j)],b=grain[idx(i+1,j)],c=grain[idx(i,j+1)],d=grain[idx(i+1,j+1)];
  return (a+(b-a)*u)*(1-v)+(c+(d-c)*u)*v;
}
function foldedNoise(x,y) {
  let sum=0;
  const weights=[.49,.28,.16,.07];
  for(const w of weights) {
    sum+=w*valueNoise(x,y);
    const nextX=(x*.80-y*.6)*2.11+8.4;
    y=(x*.60+y*.80)*2.11+1.9;
    x=nextX;
  }
  return sum;
}

function staticBank(width,height,coverage,coastal) {
  const canvas=createCanvas(width,height),ctx=canvas.getContext('2d');
  const raster=ctx.createImageData(width,height),pixels=raster.data;
  const unit=1/Math.min(width,height);
  for(let y=0,i=0;y<height;y++) for(let x=0;x<width;x++,i++) {
    if(!coverage[i])continue;
    const sea=coastal ? coastal[i]/coverage[i] : 0, alpha=coverage[i]/255;
    const along=(x*.9798-y*.2)*unit, across=(x*.2+y*.9798)*unit;
    const eddyX=valueNoise(along*21+4.9,across*21+2.3)-.5;
    const eddyY=valueNoise(along*21+8.7,across*21+1.5)-.5;
    const u=along*(43-3*sea)+1.35*eddyX, v=across*(54+18*sea)+1.35*eddyY;
    const roll=foldedNoise(u,v);
    const fine=foldedNoise((along+(roll-.5)*.016+eddyY*.006)*91,
      (across+(roll-.5)*.012+eddyX*.008)*172);
    const shade=valueNoise(u-.4,v-.78)-valueNoise(u,v);
    const light=Math.max(0,Math.min(1,.48+.7*(roll-.5)-.78*shade+.54*(fine-.5)));
    const edge=1-Math.min(1,alpha*1.3);
    const density=Math.max(.14,Math.min(1.85,1.02+1.4*(roll-.5)+1.7*(fine-.5)))*(1-.24*edge);
    const tone=(1-.18*edge),j=i*4;
    pixels[j]=(26+85*light)*tone;
    pixels[j+1]=(37+92*light)*tone;
    pixels[j+2]=(45+sea*5+(91+sea*10)*light)*tone;
    pixels[j+3]=(1-Math.pow(1-alpha,density))*255;
  }
  ctx.putImageData(raster,0,0);
  return canvas;
}

export class ConcealmentBank {
  constructor() {
    this.sources=[];
    this.texture=null;
    this.image=null;
    this.fallback=null;
    this.started=null;
    this.visible=false;
    this.full=false;
  }

  progress(now) {
    const f=this.started===null ? 1 : Math.max(0,Math.min(1,(now-this.started)/FADE_MS));
    return f*f*(3-2*f);
  }

  update(renderer,project,key) {
    const sources=(project?.layers || []).filter(isConcealment).map(layer=>({
      id:layer.id, mask:renderer.layers.get(layer.id).maskCanvas, closed:layer.enabled,
      seaBank:layer.params.fogStyle==='sea-bank'
    })).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
    if(key===this.key && sources.length===this.sources.length && sources.every((z,i)=>
      z.mask===this.sources[i].mask && z.closed===this.sources[i].closed && z.seaBank===this.sources[i].seaBank && z.id===this.sources[i].id))return;
    const sameGeometry=key===this.key && sources.length===this.sources.length &&
      sources.every((z,i)=>z.id===this.sources[i].id && z.mask===this.sources[i].mask);
    const previous=sameGeometry && renderer.gl && this.image;
    const now=performance.now(), progress=this.progress(now);
    this.sources=sources;this.key=key;
    this.visible=false;this.full=false;this.fallback=null;this.started=null;
    if(!sources.length) {
      this.image=null;
      if(renderer.gl && this.texture)renderer.gl.deleteTexture(this.texture);
      this.texture=null;
      return;
    }

    const {width,height}=maskSize(sources[0].mask.width,sources[0].mask.height,1024);
    const count=width*height;
    const closed=new Uint8Array(count),open=new Uint8Array(count);
    const allCoastal=sources.every(z=>z.seaBank);
    const coastal=allCoastal ? closed : sources.some(z=>z.seaBank) ? new Uint8Array(count) : null;
    for(const z of sources) {
      const coverage=readCoverage(z.mask,z.closed && z.seaBank);
      addZone(z.closed?closed:open,coverage,z.closed);
      if(coastal && !allCoastal && z.seaBank && z.closed)addZone(coastal,coverage,true);
    }
    const data=new Uint8Array(count*4);
    this.full=true;
    for(let i=0;i<count;i++) {
      const j=4*i;
      // Sum closes interlocking edges; fully opened ink wins an overlap.
      let next=Math.min(closed[i],255-open[i]);
      if(next>=248)next=255;
      const old=previous?Math.round(previous.data[j]*(1-progress)+previous.data[j+1]*progress):next;
      const start=Math.max(next,old); // Cover immediately; dissipate only on reveal.
      const nextSea=allCoastal ? next : Math.min(next,coastal?.[i] || 0);
      const previousSea=previous && old>next
        ? Math.round(previous.data[j+2]*(1-progress)+previous.data[j+3]*progress) : nextSea;
      data[j]=start;data[j+1]=next;data[j+2]=Math.min(start,previousSea);data[j+3]=nextSea;
      if(start>next)this.started=now;
      if(next)this.visible=true;
      if(next<255)this.full=false;
      closed[i]=next;
      if(coastal)coastal[i]=nextSea;
    }
    this.image={data,width,height};
    if(renderer.gl && !renderer.lost) {
      if(this.texture)renderer.gl.deleteTexture(this.texture);
      this.texture=renderer.makeTexture(this.image);
    } else if(!renderer.gl && this.visible) {
      this.fallback=staticBank(width,height,closed,coastal);
    }
  }

  destroy(gl) {
    if(gl && this.texture)gl.deleteTexture(this.texture);
    this.texture=null;this.image=null;this.sources=[];this.fallback=null;
    this.started=null;this.visible=false;this.full=false;this.key=null;
  }
}
