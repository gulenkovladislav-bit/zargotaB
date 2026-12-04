const assert = require('node:assert/strict');
const path = require('node:path');
const {chromium} = require('playwright');

(async () => {
  const browser = await chromium.launch({channel:'msedge',headless:true});
  try {
    const page = await browser.newPage();
    await page.setContent('<div class="zg-story-play-world"><button data-token-id="linin-coach-boblin-passenger" style="width:400px;height:400px"><img></button></div>');
    await page.addStyleTag({path:path.resolve(__dirname,'../story-player.css')});
    await page.addScriptTag({path:path.resolve(__dirname,'../story-coach-passenger-rig.js')});
    const result = await page.evaluate(() => {
      const token=document.querySelector('button'), api=window.ZargotaCoachPassengerRig;
      api.initialTexture(token.dataset.tokenId,null,token);
      const rig=api.mount(token), head=token.querySelector('.zg-passenger-head');
      function pose(vertical) {
        for(let frame=0;frame<120;frame++)rig.step(1/60,vertical,0);
        const m=new DOMMatrix(getComputedStyle(head).transform);
        return {xLength:Math.hypot(m.a,m.b),yLength:Math.hypot(m.c,m.d),
          dot:m.a*m.c+m.b*m.d,tilt:Math.atan2(m.b,m.a)*180/Math.PI};
      }
      const left=pose(100),right=pose(-100);
      const replacement=token.cloneNode(false);
      replacement.append(document.createElement('img'));
      token.replaceWith(replacement);
      rig.rebind(replacement);
      const keptHead=replacement.querySelector('.zg-passenger-head')===head;
      const independent=!head.closest('.zg-passenger-skin') && replacement.querySelectorAll('feDisplacementMap').length===2;
      const lightMatches=getComputedStyle(head,'::after').backgroundImage===getComputedStyle(head,'::before').backgroundImage;
      rig.reset();
      const resting=new DOMMatrix(getComputedStyle(head).transform).isIdentity;
      rig.dispose();
      return {left,right,keptHead,independent,lightMatches,resting};
    });
    assert.ok(result.independent && result.keptHead && result.lightMatches && result.resting);
    assert.ok(result.left.tilt<-.5 && result.right.tilt>.5);
    for (const pose of [result.left,result.right]) {
      assert.ok(Math.abs(pose.tilt)<2 && Math.abs(pose.dot)<1e-6);
      assert.ok(Math.abs(pose.xLength-1)<1e-6 && Math.abs(pose.yLength-1)<1e-6);
    }
    console.log('PASS head rotates rigidly in both directions, shares its lamp layer and survives scene redraw.');
  } finally {
    await browser.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
