const {test}=require('node:test');
const assert=require('node:assert/strict');
const {insideEllipse,createLadleGesture}=require('../story-family-meal.js');
const zones={
  pot:{left:100,top:100,width:200,height:100},
  mother:{left:400,top:200,width:200,height:200},
  father:{left:650,top:200,width:200,height:200},
  self:{left:900,top:200,width:200,height:200}
};
const pot={x:200,y:150},mother={x:500,y:302},table={x:350,y:190};

test('liquid hit areas exclude the pot rim and bowl bounding-box corners',()=>{
  assert(insideEllipse(pot,zones.pot));
  assert(!insideEllipse({x:101,y:101},zones.pot));
  const g=createLadleGesture();g.take(table);
  assert.equal(g.move({x:101,y:101},zones),null);
  assert.equal(g.move(pot,zones),'pot');g.begin('pot');g.finish();
  assert.equal(g.move({x:401,y:201},zones),null);
  assert.equal(g.move({x:500,y:390},zones),null);
  assert.equal(g.move(mother,zones),'mother');
});
test('taking the ladle does not scoop; an actual move into the pot is needed',()=>{
  const g=createLadleGesture();g.take(pot);
  assert.equal(g.state.loaded,false);assert.equal(g.state.phase,'empty');
  assert.equal(g.move(pot,zones),null);
  assert.equal(g.move({x:203,y:151},zones),null);
  assert.equal(g.move(table,zones),null);
  assert.equal(g.move(pot,zones),'pot');
  assert.equal(g.begin('pot'),true);assert.equal(g.state.loaded,false);
  assert.equal(g.finish(),true);assert.equal(g.state.loaded,true);
});
test('carrying cannot trigger a second scoop, and pouring leaves an empty held ladle',()=>{
  const g=createLadleGesture();g.take(table);g.move(pot,zones);g.begin('pot');g.finish();
  assert.equal(g.move(pot,zones),null);assert.equal(g.begin('pot'),false);
  assert.equal(g.move(mother,zones),'mother');assert(g.begin('mother'));
  assert.equal(g.begin('father'),false,'Concurrent recipient cannot steal the same portion');
  assert(g.finish());assert.equal(g.state.loaded,false);assert.equal(g.state.held,true);
  assert.equal(g.finish(),false,'Completion cannot run twice');
  assert.equal(g.move(mother,zones),null);assert.equal(g.begin('mother'),false,'No automatic refill or empty pour');
  assert.equal(g.move(pot,zones),'pot','Return to pot is required for the next portion');
});
test('leaving the pot before completing the dip cancels without a full ladle',()=>{
  const g=createLadleGesture();g.take(table);g.move(pot,zones);g.begin('pot');g.cancel();
  assert.equal(g.state.loaded,false);assert.equal(g.state.phase,'empty');
  assert.equal(g.finish(),false);assert.equal(g.move(mother,zones),null);
});
test('withdrawing during a dip interrupts it even when the cup immediately re-enters',()=>{
  const g=createLadleGesture();g.take(table);g.move(pot,zones);assert(g.begin('pot'));
  g.move({x:305,y:150},zones);
  assert.equal(g.state.phase,'empty');assert.equal(g.state.loaded,false);
  assert.equal(g.move(pot,zones),'pot');
  assert.equal(g.finish(),false,'An interrupted dip cannot finish after returning');
  assert(g.begin('pot'));assert(g.finish(),'A new complete dip can fill the cup');
});
test('losing the pointer during a dip does not grant soup',()=>{
  const g=createLadleGesture();g.take(table);g.aim('pot');g.begin('pot');
  assert.equal(g.move(null,zones),null);assert.equal(g.state.phase,'empty');
  assert.equal(g.finish(),false);assert.equal(g.state.loaded,false);
});
test('putting down and retaking a full ladle resets it rather than duplicating soup',()=>{
  const g=createLadleGesture();g.take(table);g.aim('pot');g.begin('pot');g.finish();
  g.drop();assert.equal(g.state.loaded,false);assert.equal(g.state.held,false);
  assert.equal(g.move(mother,zones),null);assert.equal(g.begin('mother'),false);
  g.take(table);assert.equal(g.state.loaded,false);
});
test('keyboard actions have the same explicit scoop-then-pour order',()=>{
  const g=createLadleGesture();g.take(null);
  assert.equal(g.aim('mother'),null);assert.equal(g.begin('mother'),false);
  assert.equal(g.aim('pot'),'pot');assert(g.begin('pot'));assert(g.finish());
  assert.equal(g.aim('father'),'father');assert(g.begin('father'));assert(g.finish());
  assert.equal(g.aim('self'),null);
});
