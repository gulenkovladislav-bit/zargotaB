'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const preview = pathToFileURL(path.resolve(__dirname, '../output/lin-in-boblin-token-preview/ride-test.html')).href;
const proof = process.argv[2];
const refusalProof = process.argv[3];
const cue = 'lantern-burn-pulse.wav';

// Measure the two last heart sounds separately, after the 1.04-second string impact.
function verifyPulseMix() {
  const data=fs.readFileSync(path.resolve(__dirname,'../assets/stories/audio/lin-in',cue));
  const rate=data.readUInt32LE(24), stride=data.readUInt16LE(32);
  const start=data.indexOf('data',36,'ascii')+8;
  function rms(from,to) {
    let sum=0,count=0;
    for(let i=Math.round(from*rate);i<Math.round(to*rate);i++){
      const sample=data.readInt16LE(start+i*stride)/32768;
      sum+=sample*sample;
      count++;
    }
    return Math.sqrt(sum/count);
  }
  const gap=rms(1.88,1.96);
  for(const level of [rms(1.50,1.82),rms(2.02,2.36)]) {
    assert(level>.08 && level>gap*4,'individual heartbeat is distinct from the quiet gap');
  }
}

async function verify(browser, muted) {
  const page = await browser.newPage({viewport:{width:1440,height:810},reducedMotion:muted?'reduce':'no-preference'});
  try {
    await page.addInitScript(() => {
      window.burnAudio=[];
      const play=HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play=function(...args) {
        if(this.src.endsWith('courtyard-freeroam.mp3'))window.rideScore=this;
        if (/lantern-burn|heartbeat-bite/.test(this.src)) {
          window.burnAudio.push(this.src.split('/').pop());
          window.burnCue=this;
          if(window.rideScore){
            const score=window.rideScore, onset=performance.now();
            window.shockLevels=[];
            const sample=()=>{
              const elapsed=performance.now()-onset;
              window.shockLevels.push({elapsed,score:score.volume,cue:this.volume,time:score.currentTime});
              if(elapsed<3900)requestAnimationFrame(sample);
            };
            sample();
          }
          this.addEventListener('playing',()=>window.burnAudio.push('playing:'+this.src.split('/').pop()),{once:true});
        }
        return play.apply(this,args);
      };
      document.addEventListener('DOMContentLoaded',() => {
        const flashes=new WeakSet();
        window.burnCount=0;
        new MutationObserver(() => {
          const art=document.querySelector('.zg-burn-figures');
          if(art && !flashes.has(art.parentElement)){
            flashes.add(art.parentElement);
            window.burnCount++;
          }
          if (art && !window.burnFrame) {
            const player=art.closest('.zg-story-player');
            window.burnFrame={time:Date.now(),src:art.currentSrc||art.src,width:art.naturalWidth,height:art.naturalHeight,
              coversViewport:art.offsetWidth===innerWidth && art.offsetHeight===innerHeight,
              shake:getComputedStyle(player).animationName,
              hp:ZargotaStoryPlayer.getState().character.hp,edge:getComputedStyle(art.parentElement,'::after').backgroundImage};
          }
        }).observe(document.body,{subtree:true,childList:true});
      });
    });
    await page.goto(preview+'?free=1');
    if (muted) {
      await page.evaluate(() => {
        ZargotaI18n.setLocale('uk',{persist:false});
        const episode=JSON.parse(document.querySelector('#ride-episode').textContent);
        episode.player={...episode.player,hp:1};
        ZargotaStoryPlayer.start(episode);
      });
      const settings=page.locator('.zg-play-settings');
      await settings.locator('summary').click();
      const toggle=settings.getByRole('button',{name:/Звук:/});
      if(await toggle.getAttribute('aria-pressed')==='true')await toggle.click();
      await settings.locator('summary').click();
    }else{
      // Normal solo score, after the passenger has left and the wagon is moving again.
      await page.evaluate(()=>{
        const episode=JSON.parse(document.querySelector('#ride-episode').textContent);
        episode.testDialogueId='linin-coach-alone';
        ZargotaStoryPlayer.start(episode);
      });
      await page.getByRole('button',{name:'Ехать дальше'}).click();
      await page.waitForFunction(()=>window.rideScore?.currentTime>0 && !window.rideScore.paused);
    }
    const lamp=page.locator('.zg-coach-lantern');
    const meter=page.locator('.zg-story-health [role="meter"]');
    const hp=Number(await meter.getAttribute('aria-valuenow'));
    assert.equal(await lamp.getAttribute('aria-pressed'),'true');
    await lamp.click({force:true});
    assert.equal(await lamp.getAttribute('aria-pressed'),'false');
    assert.equal(Number(await meter.getAttribute('aria-valuenow')),hp);
    assert.deepEqual(await page.evaluate(()=>window.burnAudio),[]);
    assert.equal(await page.locator('.zg-coach-burn-vision').count(),0);
    await lamp.click({force:true});
    await page.waitForTimeout(10100);

    let session;
    const frames=[];
    if(proof && !muted) {
      session=await page.context().newCDPSession(page);
      session.on('Page.screencastFrame',event=>{
        frames.push({time:event.metadata.timestamp*1000,data:event.data});
        session.send('Page.screencastFrameAck',{sessionId:event.sessionId}).catch(()=>{});
      });
      await page.addStyleTag({content:'#rig-preview-controls{visibility:hidden}'});
      await session.send('Page.startScreencast',{format:'jpeg',quality:92,everyNthFrame:1});
      await page.waitForTimeout(160);
    }
    await lamp.click({force:true,clickCount:2});
    await page.keyboard.press('Space');
    await page.mouse.click(1130,660);
    assert(await page.locator('.is-coach-burn-stunned').count(),'input cannot dismiss the first heartbeat');
    const dialogue=page.locator('.zg-story-dialogue');
    await dialogue.locator('.zg-story-line').filter({hasText:'…'}).waitFor();
    const portrait=dialogue.locator('.zg-story-speaker-portrait');
    assert.match(await portrait.getAttribute('src'),/lin-in-frightened\.webp$/);
    await portrait.evaluate(img=>img.decode());
    await page.locator('.zg-coach-burn-vision').waitFor({state:'detached'});
    const result=await page.evaluate(()=>({frame:window.burnFrame,audio:window.burnAudio,dead:ZargotaStoryPlayer.getState().dead}));
    assert.match(result.frame.src,/lantern-burn-vision\.webp$/);
    assert(result.frame.width>result.frame.height,'horizontal artwork decoded at contact');
    assert(result.frame.coversViewport,'the vision covers the whole player');
    assert.equal(result.frame.shake,muted?'none':'zg-coach-burn-recoil');
    assert.match(result.frame.edge,/radial-gradient/);
    assert.equal(result.frame.hp,Math.max(1,hp-1),'one nonlethal HP from actual hot contact');
    assert.equal(Number(await meter.getAttribute('aria-valuenow')),result.frame.hp);
    assert.equal(await lamp.getAttribute('aria-pressed'),'false');
    assert(!result.dead);
    assert.deepEqual(result.audio.sort(),muted?[]:[cue,'playing:'+cue].sort());
    await dialogue.locator('.zg-dialogue-page-nav button').nth(1).click();
    await dialogue.getByText(muted?'Що це було?':'Что это было?',{exact:true}).waitFor();
    if(!muted){
      await page.waitForFunction(()=>window.burnCue.currentTime>2.35 && window.burnCue.volume>.3 && !window.burnCue.muted);
      if(proof)await page.screenshot({path:path.join(path.dirname(proof),'lantern-aftershock.jpg'),quality:89});
      await page.waitForFunction(()=>window.shockLevels.at(-1).elapsed>=3900);
      const samples=await page.evaluate(()=>window.shockLevels),base=samples[0];
      const hold=samples.filter(s=>s.elapsed>180 && s.elapsed<2400);
      assert(hold.length>2 && hold.every(s=>s.score<=base.score*.06 && s.cue>.5),'music quiet underneath the heartbeat');
      assert(samples.some(s=>s.elapsed>2500 && s.score>base.score*.25 && s.score<base.score*.75),'gradual recovery');
      assert(Math.abs(samples.at(-1).score-base.score)<.0001 && samples.at(-1).time-base.time>3.6,'original level and uninterrupted playhead');
    }
    if(session) {
      await session.send('Page.stopScreencast');
      // Compositor frames arrive after the DOM notification. Capture the middle of the glimpse.
      const peak=frames.filter(f=>f.time-result.frame.time>=60 && f.time-result.frame.time<=275);
      assert(peak.length,'captured the rendered vision');
      const nearest=peak.reduce((a,b)=>Math.abs(a.time-result.frame.time-101)<Math.abs(b.time-result.frame.time-101)?a:b);
      fs.writeFileSync(proof,Buffer.from(nearest.data,'base64'));
      await session.detach();
    }
    const finish=dialogue.locator('.zg-story-answers button:only-child');
    const finishLabel=muted?'Завершити розмову':'Завершить разговор';
    assert.equal(await finish.textContent(),finishLabel);
    await finish.click();
    await dialogue.waitFor({state:'hidden'});
    await lamp.click({force:true});
    assert.equal(await lamp.getAttribute('aria-pressed'),'true','she can still relight the lantern');
    const thinking=await page.evaluate(()=>{
      const episode=JSON.parse(document.querySelector('#ride-episode').textContent);
      return new URL(episode.speakers['lin-in'].emotions.thinking.portrait,document.baseURI).href;
    });
    // Try immediately and again after the relit lamp would ordinarily have burned her.
    for(const delay of [0,10100]){
      if(delay)await page.waitForTimeout(delay);
      await lamp.click({force:true});
      await dialogue.getByText('Не хочу.',{exact:true}).waitFor({timeout:4000});
      assert.equal(await dialogue.getAttribute('data-speaker'),'lin-in');
      assert.equal(await portrait.evaluate(img=>img.src),thinking);
      await portrait.evaluate(img=>img.decode());
      assert.equal(await lamp.getAttribute('aria-pressed'),'true','refusing to touch it keeps the flame lit');
      assert.equal(await finish.textContent(),finishLabel,'the refusal is a single line that immediately offers to finish');
      if(refusalProof && !muted && !delay)await page.screenshot({path:refusalProof,style:'#rig-preview-controls{visibility:hidden}'});
      await finish.click();
      await dialogue.waitFor({state:'hidden',timeout:2000});
      const current=await page.evaluate(()=>({hp:ZargotaStoryPlayer.getState().character.hp,flashes:window.burnCount,audio:window.burnAudio.slice().sort()}));
      assert.equal(current.hp,result.frame.hp);
      assert.equal(Number(await meter.getAttribute('aria-valuenow')),result.frame.hp);
      assert.equal(current.flashes,1,'a refusal never replays the vision');
      assert.deepEqual(current.audio,result.audio,'a refusal never replays the burn or heartbeat');
    }
  }finally{await page.close();}
}
(async()=>{
  verifyPulseMix();
  const b=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',args:['--autoplay-policy=no-user-gesture-required']});
  try { await Promise.all([verify(b,false),verify(b,true)]); }
  finally {await b.close();}
  console.log('PASS cold/hot touch, one nonlethal injury and vision, heartbeat, mix and reduced motion. Relighting and both early/late refusals keep the flame lit and show one thinking line in RU/UK.');
})().catch(e=>{console.error(e);process.exitCode=1;});
