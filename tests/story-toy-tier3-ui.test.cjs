const test=require('node:test'),assert=require('node:assert/strict');
const {harness,settle}=require('./story-toy-battle-ui.test.cjs');
function board(reduced=false,role='wizard',skills=['wide-magic','burn']){return harness(reduced,role,'ru',s=>{
 s.skipOpening=true;s.meadow.openingPending=false;s.props=[];s.houses=[];delete s.arrivals;
 s.entities=s.entities.filter(e=>['knight','wizard','villager','mother','other','minion'].includes(e.id));
 const get=id=>s.entities.find(e=>e.id===id);Object.assign(get('wizard'),{x:65,y:50});Object.assign(get('knight'),{x:25,y:20});Object.assign(get('minion'),{x:80,y:80});
 for(const [i,id]of ['villager','mother','other'].entries())Object.assign(get(id),{x:50,y:42+i*8,hp:4,maxHp:4});
},false,'interception',false,false,null,{stageId:'meadow',upgrades:{wizard:skills,knight:['bombard','renewal']}});}
test('area pointer preview highlights the exact three victims and starts all heart losses on the same frame',async()=>{
 const h=board();h.action('burn').click();const field=h.byClass('zg-toy-stage-field'),r=field.getBoundingClientRect();
 field.dispatch('pointermove',{clientX:r.left+r.width*.5,clientY:r.top+r.height*.5});await h.advance(16);
 assert.equal(h.byClass('zg-toy-stage-destination').dataset.mode,'area');assert.equal(h.byClass('zg-toy-stage-destination').dataset.valid,'true');
 const ids=['villager','mother','other'];for(const id of ids)assert(h.token(id).classList.contains('is-area-target'));
 field.dispatch('click',{clientX:r.left+r.width*.5,clientY:r.top+r.height*.5});
 let found=false;
 for(let n=0;n<120;n++){await h.advance(16);const count=ids.filter(id=>h.token(id).querySelector('.zg-toy-token-health').dataset.breaking==='true').length;if(count){assert.equal(count,3,'first damaged frame must include every target');found=true;break;}}
 assert(found);assert.equal(h.action('burn').disabled,true);await h.advance(2600);
 for(const id of ids){assert.equal(h.state.entities.find(e=>e.id===id).hp,2);assert.equal(h.token(id).querySelectorAll('.zg-toy-heart').length,2);}
 assert.equal(h.byClass('zg-toy-area-impact'),null);h.stop();await settle();assert.equal(h.frames.size,0);
});
test('area damage supports reduced motion and cancelling during the projectile',async()=>{
 for(const reduced of [false,true]){const h=board(reduced);h.action('cast').click();h.token('mother').click();await h.advance(reduced?2000:80);if(reduced)for(const id of ['villager','mother','other'])assert.equal(h.token(id).querySelectorAll('.zg-toy-heart').length,3);h.stop();await settle();assert.equal(h.frames.size,0);assert.equal(h.timers.size,0);}
});
test('renewal revives an unconverted resident and cannot be selected twice',async()=>{
 const h=board(true,'knight');h.action('renewal').click();await h.advance(3000);assert.equal(h.state.entities.find(e=>e.id==='villager').maxHp,5);assert.equal(h.action('renewal').querySelector('.zg-toy-cost-uses').textContent,'0/1');assert.equal(h.action('renewal').disabled,true);h.stop();await settle();
});

test('clicking the edge of a token keeps the preview circle center instead of snapping',async()=>{
 const h=board(true);h.action('cast').click();const field=h.byClass('zg-toy-stage-field'),r=field.getBoundingClientRect(),pointer={detail:1,clientX:r.left+r.width*.5,clientY:r.top+r.height*.45};
 field.dispatch('pointermove',pointer);await h.advance(16);
 const ids=['villager','mother','other'].filter(id=>h.token(id).classList.contains('is-area-target'));
 assert.equal(ids.length,2);h.token('mother').click(pointer);await h.advance(2500);
 for(const id of ['villager','mother','other'])assert.equal(h.state.entities.find(e=>e.id===id).hp,ids.includes(id)?3:4);
 h.stop();await settle();
});
