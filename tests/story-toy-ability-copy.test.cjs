const test=require('node:test'),assert=require('node:assert/strict');
const {harness,settle}=require('./story-toy-battle-ui.test.cjs');
for(const lang of ['ru','uk'])test('ability cards explain independent passive and carry without future enemy spoilers: '+lang,async()=>{
 const h=harness(true,'wizard',lang,s=>{s.skipOpening=true;if(s.meadow)s.meadow.openingPending=false;s.necromancy=true;},false,'interception',false,false,null,{stageId:'approach'});
 await settle();const summon=h.action('summon').dataset.skillDescription;
 assert(!/лучник|копейщик|списник/i.test(summon));assert.match(summon,lang==='ru'?/Выжившие.*следующую локацию/:/Уцілілі.*наступну локацію/);
 h.token('minion').click();const passive=h.byClass('zg-toy-passive-card');assert(passive);
 assert(!/жител|лучник|копейщик|списник|рыцар|лицар/i.test(passive.dataset.skillDescription));
 assert.match(passive.dataset.skillDescription,lang==='ru'?/отдельно от обычной атаки/:/окремо від звичайної атаки/);
 assert.equal(h.byClass('zg-toy-passive-label').textContent,lang==='ru'?'Пассивная способность':'Пасивна здібність');
 h.stop();await settle();
});
test('resident shelter card explains both rolls and once-per-battle restriction',async()=>{
 const h=harness(true,'knight','ru',s=>{s.skipOpening=true;if(s.meadow)s.meadow.openingPending=false;},false,'interception',false,false,null,{stageId:'approach'});
 await settle();h.token('mother').click();const text=h.action('hide').dataset.skillDescription;
 assert.match(text,/Раз за бой/);assert.match(text,/оба броска дадут 4/);assert.match(text,/следующего хода рыцаря/);
 h.stop();await settle();
});
