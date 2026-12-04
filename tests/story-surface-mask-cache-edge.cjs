const {chromium}=require('playwright'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});
 try{
  const page=await browser.newPage();await page.setContent('<!doctype html><body></body>');
  await page.addScriptTag({path:path.resolve('story-surface-zones.js')});
  const result=await page.evaluate(async()=>{
   const canvas=document.createElement('canvas');canvas.width=canvas.height=20;const ctx=canvas.getContext('2d');ctx.fillRect(10,0,10,20);
   const bitmap={format:'png',data:canvas.toDataURL().split(',')[1]},original=ZargotaSurfaceZones.prepare(bitmap);await original.loaded;
   const clone=structuredClone(bitmap),copy=ZargotaSurfaceZones.prepare(clone);
   const free=ZargotaSurfaceZones.blocks(clone,{x:10,y:10},{x:40,y:90});
   const blocked=ZargotaSurfaceZones.blocks(structuredClone(bitmap),{x:10,y:50},{x:90,y:50});
   ctx.clearRect(0,0,20,20);clone.data=canvas.toDataURL().split(',')[1];const changed=ZargotaSurfaceZones.prepare(clone);await changed.loaded;
   return {sameDecoded:copy===original,ready:copy.ready,free,blocked,changed:changed!==copy,erased:ZargotaSurfaceZones.contains(clone,{x:75,y:50}),originalIntact:ZargotaSurfaceZones.contains(bitmap,{x:75,y:50})};
  });
  assert.deepEqual(result,{sameDecoded:true,ready:true,free:false,blocked:true,changed:true,erased:false,originalIntact:true});
  console.log('PASS brush collision: cloned masks reuse pixels, free paths stay open, barriers hold, repaint invalidates only changed content.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
