// Direction is a travel property. Compare translated frames in the arrow's
// corridor instead of just checking that two frames have different colors.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_PATH||'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});
try {
  const page=await browser.newPage();
  await page.route('http://map.test/**',async route=>{
    const name=new URL(route.request().url()).pathname;
    if(name==='/')return route.fulfill({contentType:'text/html',body:'<canvas></canvas>'});
    if(!/^\/src\/[\w-]+\.mjs$/.test(name))return route.abort();
    return route.fulfill({contentType:'text/javascript',body:await readFile(new URL('..'+name,import.meta.url))});
  });
  await page.goto('http://map.test/');
  const results=await page.evaluate(async()=>{
    const {BattlemapRenderer}=await import('/src/renderer.mjs');
    const width=640,height=360;
    const source=document.createElement('canvas');source.width=width;source.height=height;
    const paint=source.getContext('2d');paint.fillStyle='#344c53';paint.fillRect(0,0,width,height);
    // A strip of irregular source pigment and a unique red marking. A flat
    // band above it makes any unwanted additive surface pass detectable.
    for(let x=25;x<615;x++){
      const pattern=Math.sin(x*.72)+.7*Math.sin(x*.39)+.3*Math.sin(x*.174);
      paint.fillStyle='rgb('+Math.round(90+38*pattern)+','+Math.round(86+22*pattern)+',100)';
      paint.fillRect(x,177,1,15);
    }
    paint.fillStyle='#e62f16';paint.fillRect(220,177,7,15);
    paint.fillStyle='#ff00ff';paint.fillRect(301,172,12,18);
    // A ramp pointing into the island reveals a flat streak if backtracing
    // collapses several destinations onto the same row of bank pigment.
    for(let x=249;x<299;x++){
      paint.fillStyle='rgb('+((x-249)*4)+',60,90)';
      paint.fillRect(x,170,1,6);
    }
    paint.clearRect(394,174,12,16);
    const asset={id:'river',width,height,src:source.toDataURL()};
    const rectangle=(x0,y0,x1,y1,mode,order)=>({points:[[x0/width,y0/height],[x1/width,y0/height],
      [x1/width,y1/height],[x0/width,y1/height]],mode,feather:0,order});
    const mask={strokes:[],polygons:[rectangle(32,162,608,198,'add',1),
      rectangle(298,168,316,194,'erase',2)],raster:null};
    const downstream={points:[[.15,.5],[.85,.5]],strength:1};
    const upstream={points:[...downstream.points].reverse(),strength:1};
    const water={id:'pool',type:'water',enabled:true,opacity:1,mask,flow:[],params:{
      direction:57,speed:.68,strength:.62,scale:1.2,foam:0,surfaceDetail:0,gust:0}};
    const project={asset,layers:[water],view:{zoom:1},playback:{paused:false},grid:{enabled:false}};
    const renderer=new BattlemapRenderer(document.querySelector('canvas'));renderer.resize(width,height);
    if(!renderer.gl)throw new Error('WebGL2 unavailable');
    const capture=t=>{
      renderer.render(t);
      const rgba=new Uint8Array(width*height*4);
      renderer.gl.readPixels(0,0,width,height,renderer.gl.RGBA,renderer.gl.UNSIGNED_BYTE,rgba);
      return rgba;
    };
    const pixel=(x,y)=>((height-1-y)*width+x)*4;
    await renderer.setProject({...project,layers:[]});
    const base=capture(1);
    function travel(first,last){
      // Directly register the RGB observations of the source pigment. No
      // subtraction of the still photo: if only highlights animate this fails.
      const scores=[];
      for(let shift=-4;shift<=4;shift++){
        let error=0,n=0;
        for(let y=179;y<191;y+=2)for(let x=100;x<545;x++){
          if(x>280&&x<341)continue;
          const a=pixel(x,y),b=pixel(x+shift,y);
          error+=Math.abs(first[a]-last[b])+Math.abs(first[a+1]-last[b+1]);n++;
        }
        scores.push({shift,error:error/n});
      }
      return scores.sort((a,b)=>a.error-b.error)[0].shift;
    }
    const checks=[];
    for(const guides of [[downstream],[downstream,upstream]]){
      await renderer.setProject({...project,layers:[{...water,flow:guides}]});
      const shifts=[];
      for(let index=0;index<8;index++){
        const t=10+index*.39;
        shifts.push(travel(capture(t),capture(t+.29)));
      }
      let flatDelta=0,outside=0,protectedDelta=0,leaked=0,displacedMark=false;
      let transparentDelta=0,minRampSlope=Infinity,jump=0,mean=0,previous=capture(17.1);
      // Covers both phase resets for multiple local phase offsets. A local
      // saturated island lies on the sampling trajectory at maximum travel.
      for(let frame=1;frame<=96;frame++){
        const next=capture(17.1+frame/32);
        let delta=0,count=0;
        for(let y=179;y<191;y+=2)for(let x=80;x<560;x+=3){
          const i=pixel(x,y);
          delta+=Math.abs(next[i]-previous[i]);count++;
          if(x>199&&x<248&&(x<219||x>227)&&next[i]-next[i+1]>65&&next[i]-next[i+2]>80&&Math.abs(next[i]-base[i])>35)displacedMark=true;
        }
        for(let x=0;x<width;x++){
          outside+=Math.abs(next[pixel(x,156)]-base[pixel(x,156)]);
          flatDelta+=Math.abs(next[pixel(x,165)]-base[pixel(x,165)]);
        }
        for(let x=281;x<332;x++)for(let y=169;y<193;y++){
          const i=pixel(x,y);
          if(x>=298&&x<316) {
            for(let c=0;c<3;c++)protectedDelta+=Math.abs(next[i+c]-base[i+c]);
          }else if(next[i]>175 && next[i+2]>160 && next[i+1]<48)leaked++;
        }
        for(let x=283;x<295;x++){
          const slope=(next[pixel(x+2,173)]-next[pixel(x,173)])/2;
          minRampSlope=Math.min(minRampSlope,slope);
        }
        for(let x=394;x<406;x++)for(let y=174;y<190;y++){
          const i=pixel(x,y);
          for(let c=0;c<4;c++)transparentDelta+=Math.abs(next[i+c]-base[i+c]);
        }
        jump=Math.max(jump,delta/count);mean+=delta/count;previous=next;
      }
      checks.push({shifts,flatDelta,outside,protectedDelta,leaked,displacedMark,transparentDelta,minRampSlope,maxFrameDelta:jump,meanFrameDelta:mean/96});
    }
    // On flat water ripples can be switched on independently after testing
    // pure source advection. There is no texture transport signal on flat RGB.
    await renderer.setProject({...project,layers:[{...water,flow:[downstream,upstream],params:{...water.params,surfaceDetail:1}}]});
    let a=capture(25),b=capture(25.2),surfaceDelta=0;
    for(let x=100;x<540;x++)surfaceDelta+=Math.abs(a[pixel(x,165)]-b[pixel(x,165)]);
    await renderer.setProject({...project,layers:[{...water,flow:[downstream,upstream]}]});
    // Changing the speed of a river which has been running a long time must
    // change its velocity without teleporting all the surface reflections.
    let lastFrame=capture(1500);
    let frozenDifference=0;
    for(const value of [.2,.93,0]){
      const edit={...water,flow:[downstream,upstream],params:{...water.params,speed:value}};
      await renderer.setProject({...project,layers:[edit]});
      const unchanged=capture(1500);
      for(let n=0;n<lastFrame.length;n++)frozenDifference+=Math.abs(unchanged[n]-lastFrame[n]);
      lastFrame=unchanged;
    }
    const stationary=capture(1503);
    let stoppedDelta=0;
    for(let n=0;n<lastFrame.length;n++)stoppedDelta+=Math.abs(stationary[n]-lastFrame[n]);
    renderer.destroy();
    return {checks,surfaceDelta,frozenDifference,stoppedDelta};
  });
  console.log(JSON.stringify(results,null,2));
  assert.equal(results.frozenDifference,0,'speed edits must preserve the rendered frame at the edit time');
  assert.equal(results.stoppedDelta,0,'zero speed holds a river on its current frame');
  assert.ok(results.surfaceDelta>50,'optional surface detail must be independent of source transport');
  for(const [i,row] of results.checks.entries()){
    const sign=i===0?1:-1;
    assert.ok(row.shifts.every(shift=>shift*sign>=1),'unembellished source pigment must travel along each guide throughout the loop');
    assert.equal(row.flatDelta,0,'pure advection must not invent moving features over uniform RGB');
    assert.ok(row.displacedMark,'color from the unique red source marker must travel to a different pixel');
    assert.equal(row.outside,0,'the unpainted shore must remain unchanged');
    assert.equal(row.protectedDelta,0,'protected island pixels remain fixed');
    assert.equal(row.transparentDelta,0,'transparent holes in the artwork must stay clear');
    assert.ok(row.minRampSlope>=1,'the last wet texel must not stretch into a flat stripe beside an island');
    assert.equal(row.leaked,0,'the protected magenta island must never be sampled into adjacent water');
    assert.ok(row.meanFrameDelta>.4&&row.maxFrameDelta<row.meanFrameDelta*2.4,'no hard phase reset during repeated transport');
  }
}finally{await browser.close();}
