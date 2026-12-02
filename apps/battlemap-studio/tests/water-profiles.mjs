// Optional extra real artwork for the sea test: node tests/water-profiles.mjs /path/to/map.webp
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || '/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const external = process.argv[2];
const browser = await chromium.launch({headless:true, executablePath:process.env.BROWSER_PATH || '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});
try {
  const page = await browser.newPage();
  await page.route('https://brush.test/**', async route => {
    const name = new URL(route.request().url()).pathname;
    if (name === '/') return route.fulfill({contentType:'text/html',body:'<canvas></canvas>'});
    if (name === '/imported') return route.fulfill({contentType:'application/octet-stream',body:await readFile(external || new URL('../assets/woodland.webp',import.meta.url))});
    if (!/^\/src\/[\w-]+\.mjs$/.test(name)) return route.abort();
    return route.fulfill({contentType:'text/javascript',body:await readFile(new URL('..'+name,import.meta.url))});
  });
  await page.goto('https://brush.test/');
  const report = await page.evaluate(async () => {
    const { BattlemapRenderer } = await import('/src/renderer.mjs');
    const { createLayer } = await import('/src/model.mjs');
    const { loadImage } = await import('/src/masks.mjs');
    const renderer = new BattlemapRenderer(document.querySelector('canvas')), gl = renderer.gl;
    if (!gl) throw Error('Expected WebGL2');
    let width, height, scene;
    function fixture(w,h,portrait=false) {
      const c=document.createElement('canvas'); c.width=w; c.height=h;
      const ctx=c.getContext('2d'), image=ctx.createImageData(w,h);
      const pigment=(x,y)=>{const h=Math.sin(x*171.13+y*31.71)*9182.37;return h-Math.floor(h);};
      for(let y=0;y<h;y++) for(let x=0;x<w;x++){
        const i=(y*w+x)*4;
        const a=Math.sin(x*.39+y*.14)+.47*Math.sin(y*.69-x*.19)+.28*Math.sin(x*.81+y*.49);
        const b=Math.sin(y*.41-x*.04)+.41*Math.cos(x*.59+y*.09);
        const grain=pigment(Math.floor(x/3),Math.floor(y/3));
        image.data[i]=(portrait?148:47)+33*a+37*(grain-.5); image.data[i+1]=(portrait?93:116)+32*b;
        image.data[i+2]=(portrait?78:147)+20*(a+b)-43*(grain-.5); image.data[i+3]=255;
      }
      ctx.putImageData(image,0,0);
      return { id:'pigment-'+w, src:c.toDataURL(), width:w,height:h };
    }
    const polygon=points=>({points,feather:0,order:0,mode:'add'});
    const rect=(x,y,r,b)=>[[x,y],[r,y],[r,b],[x,b]];
    const mask=(points,hole)=>({raster:null,strokes:[],polygons:[polygon(points),...(hole?[{...polygon(hole),order:1,mode:'erase'}]:[])]});
    const template=createLayer('water','water');
    function start(asset,region) {
      width=asset.width; height=asset.height; renderer.resize(width,height);
      scene={id:asset.id,asset,view:{zoom:1,panX:0,panY:0,rotation:0},grid:{enabled:false},playback:{paused:false},
        layers:[{...template,mask:region,params:{...template.params,scale:1,strength:.86,speed:1,direction:0,foam:0,surfaceDetail:0}}]};
    }
    async function set(profile,params={},flow=[]) {
      const layer=scene.layers[0];
      await renderer.setProject({...scene,layers:[{...layer,flow,params:{...layer.params,profile,...params}}]});
    }
    function frame(time) {
      renderer.render(time);
      const pixels=new Uint8Array(width*height*4); gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      return pixels;
    }
    const index=(x,y)=>((height-y-1)*width+x)*4;
    function delta(a,b,cx,cy,r=5) {
      let sum=0;
      for(let y=cy-r;y<=cy+r;y++) for(let x=cx-r;x<=cx+r;x++) {
        const i=index(x,y); for(let c=0;c<3;c++)sum+=Math.abs(a[i+c]-b[i+c]);
      }
      return sum/((2*r+1)**2*3);
    }
    function shift(a,b,cx,cy,range=8) {
      let best=Infinity,result;
      for(let dy=-range;dy<=range;dy++)for(let dx=-range;dx<=range;dx++){
        let cost=0;
        for(let y=cy-6;y<=cy+6;y++)for(let x=cx-6;x<=cx+6;x++){
          const i=index(x,y), j=index(x+dx,y+dy);
          for(let c=0;c<3;c++)cost+=Math.abs(a[i+c]-b[j+c]);
        }
        if(cost<best){best=cost;result=[dx,dy];}
      }
      return result;
    }
    async function baseline(){await renderer.setProject({...scene,layers:[]});return frame(0);}
    const coast=rect(.2,.04,.95,.96), hole=rect(.40,.58,.49,.68);
    const guide={kind:'shore',points:[[.21,.08],[.21,.55],[.30,.90]],strength:1};
    start(fixture(410,300),mask(coast,hole));
    let original=await baseline();
    await set('shore',{bankWidth:.7},[guide]);
    const field=renderer.layers.get('water').bankField;
    const tide=[],outside=[],rocks=[],otherBank=[];
    for(let t=0;t<4.2;t+=.21){
      const f=frame(t);tide.push(shift(original,f,98,102)[0]);
      outside.push(delta(original,f,60,101)); rocks.push(delta(original,f,180,188));otherBank.push(delta(original,f,382,145));
    }
    await set('shore',{bankWidth:.10},[guide]);
    const narrow=delta(original,frame(1),120,100);
    await set('shore',{bankWidth:.95},[guide]);
    let wide=0;for(let t=0;t<2;t+=.24)wide=Math.max(wide,delta(original,frame(t),120,100));
    const reused=renderer.layers.get('water').bankField===field;
    // A current arrow is not a drawn coast. The far side of this lake must
    // follow the natural water/land boundary again after the coast is removed.
    await set('shore',{bankWidth:.65},[{...guide,kind:'current'}]);
    let automatic=0; for(let t=0;t<2;t+=.20)automatic=Math.max(automatic,delta(original,frame(t),378,145,3));
    const updated=renderer.layers.get('water').bankField!==field;
    const changed={...scene.layers[0],mask:mask(rect(.38,.04,.95,.96),hole)};
    scene={...scene,layers:[changed]};await set('shore',{bankWidth:.65});
    const movedBank=delta(original,frame(1.18),164,105,3);
    const oldBank=delta(original,frame(1.18),99,105);
    // On a portrait image the compass points right, but the unguided narrow
    // channel slopes up. The painted texture should travel up the channel.
    const mid=x=>.48-.43*(x-.5)+.15*(x-.5)**2;
    const centers=Array.from({length:24},(_,i)=>.04+.92*i/23);
    const channel=[...centers.map(x=>[x,mid(x)-.04]),...centers.slice().reverse().map(x=>[x,mid(x)+.04])];
    start(fixture(280,420,true),mask(channel));
    original=await baseline(); await set('stream',{bankWidth:.45});
    const stream=[];
    for(let t=0;t<2;t+=.24)stream.push(shift(frame(t),frame(t+.13),140,201));
    const stillSlope=delta(original,frame(1.21),140,226,3);
    const image=await loadImage('/imported');
    const resized=document.createElement('canvas');resized.width=480;resized.height=Math.round(480*image.naturalHeight/image.naturalWidth);
    resized.getContext('2d').drawImage(image,0,0,resized.width,resized.height);
    start({id:'new-import',src:resized.toDataURL(),width:resized.width,height:resized.height},mask(rect(.44,.10,.96,.72)));
    original=await baseline(); await set('sea');
    const x=Math.round(width*.79),y=Math.round(height*.19),sea=[];
    for(let t=0;t<5;t+=.23) sea.push(shift(original,frame(t),x,y,13));
    const untouched=delta(original,frame(2.1),Math.round(width*.15),Math.round(height*.5));
    await set('river');
    const river=frame(2.1);
    await set('sea');
    const seaVsRiver=delta(river,frame(2.1),x,y,14);
    // Foam in a night scene must remain illuminated by the night sky.
    // Measure the brightest painted contact at maximum slider settings.
    const night=document.createElement('canvas'); night.width=280;night.height=160;
    const context=night.getContext('2d');context.fillStyle='#061121';context.fillRect(0,0,280,160);
    start({id:'night',width:280,height:160,src:night.toDataURL()},mask(rect(.22,.01,.98,.98)));
    original=await baseline();
    const foamPeaks={};
    for(const profile of ['shore','sea']){
      await set(profile,{bankWidth:.64,foam:1,surfaceDetail:1});
      let peak=0;
      for(let t=0;t<1.8;t+=.4){
        const f=frame(t);
        for(let i=0;i<f.length;i+=4)peak=Math.max(peak,f[i]-original[i]);
      }
      foamPeaks[profile]=peak;
    }
    const error=gl.getError();renderer.destroy();
    return {tide,narrow,wide,reused,updated,automatic,movedBank,oldBank,outside:Math.max(...outside),rocks:Math.max(...rocks),
      unmarkedBank:Math.max(...otherBank),stream,stillSlope,sea,untouched,seaVsRiver,foamPeaks,error};
  });
  console.log(JSON.stringify(report));
  assert.ok(Math.min(...report.tide)<=-1 && Math.max(...report.tide)>=1,'the same painted water runs up the shore and recedes');
  assert.equal(report.narrow,0); assert.ok(report.wide>1,'a wider surf band reaches additional original paint');
  assert.ok(report.automatic>1 && report.movedBank>1); assert.equal(report.oldBank,0);
  assert.equal(report.reused,true); assert.equal(report.updated,true);
  for (const k of ['outside','rocks','unmarkedBank','stillSlope','untouched','error']) assert.equal(report[k],0,k);
  assert.ok(report.stream.filter(([x,y])=>x>=1&&y<=-1).length>=5,'an unguided stream follows both angled banks');
  const excursions=report.sea.map(p=>p[0]); assert.ok(Math.max(...excursions)-Math.min(...excursions)>=3,'ocean swells transport imported paint');
  for(const peak of Object.values(report.foamPeaks)) assert.ok(peak>5&&peak<48,'foam follows local night illumination');
  assert.ok(report.seaVsRiver>1,'sea and river produce distinct deformations at the same settings');
} finally { await browser.close(); }
