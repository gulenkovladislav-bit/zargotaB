const {test}=require('node:test'),assert=require('node:assert/strict');
const {harness,settle}=require('./story-toy-battle-ui.test.cjs');
async function atResponse(){
 const h=harness(false,'wizard','ru',state=>state.campaignTotals={saved:2,lost:1},false,'interception',false,false,null,{finale:true,cinematicFinale:true,finaleFilm:true,stageId:'finale',testScripts:['tests/helpers/toy-film-platform.js','story-toy-finale-film.js']});
 await settle();assert.equal(h.byClass('zg-final-film-gate'),null,'loaded finale starts without a second confirmation');
 const beats=new Set();
 for(let elapsed=0;elapsed<420000&&!h.byClass('zg-toy-finale-response');elapsed+=100){await h.advance(100);h.byClass('zg-final-soul-card')?.click();const beat=h.byClass('zg-toy-stage')?.dataset.finaleBeat;if(beat)beats.add(beat);}
 assert(h.byClass('zg-toy-finale-response'),'response must be reached after crown strike');
 for(const beat of ['souls-released','souls-converge','army-shattered','knight-prepares'])assert(beats.has(beat),beat);
 assert.equal(h.token('knight').dataset.status,'active');
 const spirits=h.host.all().filter(n=>n.dataset.kind==='minion'&&n.dataset.entity);
 assert(spirits.length>0);assert(spirits.every(n=>n.dataset.status==='fallen'));
 assert.equal(h.result,null);
 assert(h.sounds.includes('finale-crown-impact'));assert(h.sounds.includes('finale-soul-release'));
 assert(h.byClass('zg-toy-stage').classList.contains('is-concept-effects'));
 return h;
}
for(const tone of ['anger','doubt'])test('soul rupture waits for '+tone+' reply and explicit cast, then kills knight',async()=>{
 const h=await atResponse();
 await h.advance(15000);assert.equal(h.token('knight').dataset.status,'active');assert.equal(h.result,null);
 h.byClass('zg-toy-finale-response').querySelectorAll('button').find(n=>n.dataset.tone===tone).click();await settle();
 assert(h.action('soul-rupture'));assert.equal(h.byClass('zg-toy-finale-cast'),null);
 h.token('knight').click();await h.advance(10000);assert.equal(h.result,null);assert.equal(h.token('knight').dataset.status,'active');
 h.action('soul-rupture').click();await h.advance(1000);assert.equal(h.token('knight').dataset.status,'active');
 h.token('knight').click();
 for(let elapsed=0;elapsed<15000&&!h.result;elapsed+=100)await h.advance(100);
 assert(h.result?.state?.finaleComplete);assert.equal(h.result.state.finaleReply,tone);assert.equal(h.result.state.soulRuptureUsed,true);
 assert.equal(h.result.state.entities.find(n=>n.id==='knight').status,'fallen');
 assert(h.result.state.entities.filter(n=>n.kind==='minion').every(n=>n.status==='fallen'));
 assert.equal(h.result.state.entities.find(n=>n.id==='wizard').status,'active');
 assert(h.result.state.entities.find(n=>n.id==='wizard').hp>=1);
 assert(h.sounds.includes('finale-rupture-charge'));assert(h.sounds.includes('finale-rupture-impact'));
 assert.equal(h.byClass('zg-toy-preview-blackout'),null,'fullscreen cover is removed on story handoff');
 assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);
});
test('closing during the wizard decision cancels pending choice without completing finale',async()=>{
 const h=await atResponse();h.stop();await settle();assert.equal(h.result,null);assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);assert.equal(h.byClass('zg-toy-finale-response'),null);
});
