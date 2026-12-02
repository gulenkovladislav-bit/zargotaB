const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const pending = new Map();
class Image {
  decode() {
    const name = this.src.match(/coach-(\w+)\.webp$/)[1];
    return new Promise((resolve,reject) => pending.set(name,{resolve,reject}));
  }
}
const w = {};
vm.runInNewContext(fs.readFileSync('story-coach-passenger-rig.js','utf8'),{window:w,Image});
const {present,initialTexture} = w.ZargotaCoachPassengerRig;
const art = {src:'initial',closest:() => token};
const token = {dataset:{},querySelector:() => art,style:{setProperty(prop,value){this[prop]=value;}}};
const world = {querySelector:() => token};
const line = emotion => ({speaker:'lin-in-goblin-friend',emotion});
const flush = () => new Promise(resolve => setImmediate(resolve));

(async () => {
  assert.equal(initialTexture('unrelated',null,token),null);
  art.src=initialTexture('linin-coach-boblin-passenger',null,token);
  assert.match(art.src,/coach-listening\.webp$/);
  assert.equal(token.style['--seat-texture'],'url("'+art.src+'")','the first draw already lights the forward-facing sprite');
  present(world,line('curious'));
  present(world,line('teasing'));
  assert.match(art.src,/coach-listening\.webp$/);
  assert.equal(pending.size,3);
  pending.get('teasing').resolve();
  await flush();
  assert.equal(token.dataset.passengerExpression,'teasing');
  pending.get('speaking').resolve();
  await flush();
  assert.equal(token.dataset.passengerExpression,'teasing','late decode must not replace a later line');
  present(world,line(''));
  assert.equal(token.dataset.passengerExpression,'speaking');
  assert.equal(token.style['--seat-texture'],'url("'+art.src+'")','lamplight resolves to the same texture');
  present(world,{speaker:'lin-in',emotion:'speaking'});
  pending.get('listening').reject();
  await flush();
  assert.equal(token.dataset.passengerExpression,'speaking','a failed decode keeps the last good texture visible');
  present(world,null);
  pending.get('listening').resolve();
  await flush();
  assert.equal(token.dataset.passengerExpression,'listening');
  present(world,line('speaking'));
  present(world,line('quiet'));
  assert.equal(token.dataset.passengerExpression,'listening');
  console.log('PASS passenger expressions follow dialogue, share lamp art, and survive skipped lines or failed loads.');
})().catch(error => {console.error(error);process.exitCode=1;});
