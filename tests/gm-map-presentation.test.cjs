'use strict';
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
const w={};vm.runInNewContext(fs.readFileSync(require.resolve('../gm-campaign-seeds.js'),'utf8'),{window:w});
const copy=x=>JSON.parse(JSON.stringify(x));
const current=w.ZargotaCampaignSeeds.find(d=>d.key==='document:ebg-map-v1');
const original={watch:[.185,.36],elder:[.425,.3],grain:[.412,.415],shop:[.35,.445],tavern:[.414,.5],temple:[.59,.425],hunt:[.845,.34],farms:[.72,.59]};
function legacy(){const d=copy(current);delete d.document.map.image;d.document.map.version=1;d.document.map.pins.forEach(p=>{[p.x,p.y]=original[p.id];delete p.image;delete p.shortName;delete p.shortNameUk;});return d;}
const untouched=legacy();untouched.document.map.pins[0].description='Master note';
w.ZargotaUpgradeMapPresentation([untouched]);
assert.equal(untouched.document.map.image,current.document.map.image);
assert.equal(untouched.document.map.pins[0].description,'Master note');
assert.equal(untouched.document.image,'images/maps/ebatyetogdensk-author.png','original player image retained');
for(const alter of [d=>{d.document.map.pins[0].x=.9;},d=>{d.document.image='images/custom.png';},d=>{d.document.map.pins.pop();}]){
 const d=legacy();alter(d);const before=copy(d);w.ZargotaUpgradeMapPresentation([d]);assert.deepEqual(d,before,'custom layout must remain unchanged');
}
const already=copy(current);w.ZargotaUpgradeMapPresentation([already]);assert.deepEqual(already,copy(current));
assert.equal(w.ZargotaUpgradeMapPresentation([]).length,0,'deleted maps are not restored');
assert.equal(current.document.map.pins.length,8);
for(const p of current.document.map.pins){assert.ok(p.name&&p.nameUk&&p.shortName&&p.shortNameUk);assert.ok(p.x>0&&p.x<1&&p.y>0&&p.y<1);}
console.log('PASS approved map seed and non-destructive migration of legacy preparations');

for (const name of ['seeds','stock','cursed-house','tomas-house','town-hall','reconciliation']) {
  vm.runInNewContext(fs.readFileSync(require.resolve('../gm-morelesye-'+name+'.js'),'utf8'),{window:w});
}
const mapPreparation=require('../gm-map-preparation.js');
const handoutKey=id=>'document:morelesye-'+id;
const mapKey=handoutKey('lighthouse-v1');
function snapshot(templates) {
  return {mapKey, state:{templates}, map:templates.find(row=>row.key===mapKey), items:[]};
}
function handoutSnapshot() {
  const native=[...w.ZargotaMorelesyeSeeds,...w.ZargotaMorelesyeStock.templates,...w.ZargotaMorelesyeWorkbench.templates];
  const extras=[...w.ZargotaGrubFloorPlans.documents,...w.ZargotaTomasRooms.documents,
    ...w.ZargotaMorelesyeBoardPatch.documents,...w.ZargotaTownHall.documents];
  const s=snapshot(copy([...native,...extras.map(({key,...document})=>({key,document,ability:{},_special:'document'}))]));
  const hall=s.map.document.map.pins.find(pin=>pin.id==='elder');
  hall.plans=copy(w.ZargotaTownHall.places[0].plans);
  hall.documents=['archive-leaf','written-folio-pass'].map(id=>({key:handoutKey(id)}));
  return s;
}
const review=w.ZargotaMorelesyeReconciliation.buildDocuments;
const baseline=handoutSnapshot();
assert.equal(baseline.state.templates.filter(row=>row._special==='document'&&row.key!==mapKey).length,32);
// The prior settlement reconciliation shortened the stock price list before the plans existed.
const previous=w.ZargotaMorelesyeReconciliation.build(baseline).documents.find(row=>row.key===handoutKey('ritual-counter'));
assert.ok(previous);
Object.assign(baseline.state.templates.find(row=>row.key===previous.key).document,{text:previous.text,textUk:previous.textUk});
const packet=review(baseline);
assert.equal(packet.documents.length,9);
assert.equal(packet.removeReferences[0].keys.length,2);
const applied=snapshot(mapPreparation.build(baseline.state,packet,[]).templates);
const readDoc=id=>applied.state.templates.find(row=>row.key===handoutKey(id)).document;
assert.match(readDoc('written-folio-pass').text,/до одного месяца/);
assert.match(readDoc('archive-leaf').textUk,/чотирьох/);
assert.match(readDoc('veil-price').text,/15 серебряных/);
const appliedHall=applied.map.document.map.pins.find(pin=>pin.id==='elder');
assert.equal(appliedHall.documents.length,0);
assert.ok(appliedHall.plans.flatMap(plan=>plan.spots).find(spot=>spot.id==='keepers-desk').documents.some(row=>row.key===handoutKey('written-folio-pass')));
assert.equal(review(applied),null,'second application should not touch any written material');
const edited=handoutSnapshot();
const findEntry=id=>edited.state.templates.find(row=>row.key===handoutKey(id));
findEntry('registration').document.titleUk='Майстерський заголовок';
findEntry('archive-leaf').document.text='Пометка мастера';
edited.state.templates=edited.state.templates.filter(row=>row.key!==handoutKey('veil-price'));
const editedHall=edited.map.document.map.pins.find(pin=>pin.id==='elder');
editedHall.plans=[];
const cautious=review(edited);
assert.equal(cautious.documents.length,6);
assert.equal(cautious.removeReferences,undefined,'keep the visible copy if its floor spot or authored handout has changed');
editedHall.plans=copy(w.ZargotaTownHall.places[0].plans);
editedHall.documents.find(row=>row.key===handoutKey('written-folio-pass')).options={custom:true};
assert.equal(review(edited).removeReferences,undefined,'keep references annotated by the master');
console.log('PASS all 32 Morelesye handouts, reviewed texts, physical locations and preservation of custom preparation');
