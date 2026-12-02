const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const window={},ctx={window,w:window,localStorage:{},STORAGE_KEY:'test',t:x=>x};vm.createContext(ctx);vm.runInContext(fs.readFileSync('story-storage-codec.js','utf8'),ctx);
const codec=window.ZargotaStoryStorageCodec,episode=JSON.parse(fs.readFileSync('story-content/evan/episode-1-courtyard-v19.json')).episode,all={};
for(let i=0;i<15;i++)all['episode-'+i]={...episode,_deleted:i!==14};
const raw=JSON.stringify(all),packed=codec.pack(all),decoded=codec.unpack(JSON.parse(packed));assert.equal(JSON.stringify(decoded),raw);assert.ok(packed.length<raw.length/2);decoded['episode-0'].nodes[0].text='changed';assert.notEqual(decoded['episode-1'].nodes[0].text,'changed');
assert.equal(JSON.parse(packed).zgStoryPacked,2);assert.equal(codec.unpack(all),all);

// Existing browser data must remain readable without rewriting it first.
const legacy={zgStoryPacked:1,entries:[['s','Солом’яний коник / Соломенная лошадка'],['o',[['text',['r',0]],['__proto__','literal'],['empty',null]]],['a',[['r',1],['r',1]]],['o',[['copies',['r',2]]]]],root:['r',3]};
const legacyRaw='{"copies":[{"text":"Солом’яний коник / Соломенная лошадка","__proto__":"literal","empty":null},{"text":"Солом’яний коник / Соломенная лошадка","__proto__":"literal","empty":null}]}';
const restoredLegacy=codec.unpack(legacy);assert.equal(JSON.stringify(restoredLegacy),legacyRaw);restoredLegacy.copies[0].text='changed';assert.notEqual(restoredLegacy.copies[1].text,'changed');assert.equal(JSON.stringify(codec.unpack(legacy)),legacyRaw);

const unusual=JSON.parse('{"10":"ten","2":"two","":"empty key","__proto__":{"safe":true},"constructor":"literal","prototype":null,"українська":"ї є ґ","nested":[[],{},false,0,"",null]}');
const copies={first:unusual,second:unusual},copiesRaw=JSON.stringify(copies),copiesPacked=JSON.parse(codec.pack(copies));
const restoredCopies=codec.unpack(copiesPacked);assert.equal(JSON.stringify(restoredCopies),copiesRaw);restoredCopies.first.__proto__.safe=false;restoredCopies.first.nested[0].push('changed');
assert.equal(restoredCopies.second.__proto__.safe,true);assert.equal(restoredCopies.second.nested[0].length,0);assert.equal(unusual.__proto__.safe,true);assert.equal(JSON.stringify(codec.unpack(copiesPacked)),copiesRaw);
for(const scalar of [null,false,0,'short'])assert.equal(codec.unpack(JSON.parse(codec.pack(scalar))),scalar);

function dictionary(key=0){return {zgStoryPacked:2,keys:['text'],entries:[['o',[[key,'value']]]],root:['r',0]};}
for(const key of [-1,0.5,1,'0',null])assert.throws(()=>codec.unpack(dictionary(key)),/Invalid story key/);
for(const keys of [undefined,{},[0],new Array(1),['text','text']])assert.throws(()=>codec.unpack({...dictionary(),keys}),/Invalid story keys/);
for(const id of [-1,0.5,1,'0',null])assert.throws(()=>codec.unpack({...dictionary(),root:['r',id]}),/Invalid story reference/);
assert.throws(()=>codec.unpack({...dictionary(),root:['r',0,'extra']}),/Invalid story reference/);
for(const version of [1,2]){
 assert.throws(()=>codec.unpack({zgStoryPacked:version,keys:[],root:['r',0],entries:[['a',[['r',0]]]]}),/Invalid story reference/);
 assert.throws(()=>codec.unpack({zgStoryPacked:version,keys:[],root:['r',0],entries:[['a',[['r',1]]],['s','later']]}),/Invalid story reference/);
}
assert.throws(()=>codec.unpack({...dictionary(),entries:[['o',[[0,'first'],[0,'second']]]]}),/Duplicate story key/);
assert.throws(()=>codec.unpack({...dictionary(),entries:[['o',[[0]]]]}),/Invalid story field/);
assert.throws(()=>codec.unpack({...dictionary(),entries:[['a',[{}]]]}),/Invalid story value/);
for(const entry of [null,['s',0],['a',{}],['unknown',[]]])assert.throws(()=>codec.unpack({...dictionary(),entries:[entry]}),/Invalid story/);
assert.throws(()=>codec.unpack({zgStoryPacked:1,entries:[['o',[[0,'value']]]],root:['r',0]}),/Invalid story key/);

let stored='previous',limit=packed.length+10;ctx.localStorage.setItem=(key,value)=>{if(value.length>limit)throw Error('QuotaExceededError');stored=value;};
const source=fs.readFileSync('story-editor.js','utf8');vm.runInContext(source.slice(source.indexOf('  function saveAll('),source.indexOf('  function addTabaxiHunter(')),ctx);
assert.equal(ctx.saveAll(all),true);assert.equal(JSON.stringify(codec.unpack(JSON.parse(stored))),raw);
limit=1;const previous=stored;assert.equal(ctx.saveAll(all),false);assert.equal(stored,previous);
// Quota rescue must preserve every character, not prune archived episodes.
const compact=codec.compact(all);assert.ok(compact.length<packed.length);
assert.equal(JSON.stringify(codec.unpack(JSON.parse(compact))),raw);
limit=compact.length+1;assert.equal(ctx.saveAll(all),true);assert.equal(JSON.parse(stored).zgStoryPacked,3);assert.equal(JSON.stringify(codec.unpack(JSON.parse(stored))),raw);
const compactPrevious=stored;limit=1;assert.equal(ctx.saveAll(all),false);assert.equal(stored,compactPrevious);
for(const value of [copies,legacyRaw,'🙂 Ї Ґ ё \\ " \u0000 \ud800',null,{},[]])assert.equal(JSON.stringify(codec.unpack(JSON.parse(codec.compact(value)))),JSON.stringify(value));
let random=42;const noise=Array.from({length:300000},()=>{random=(Math.imul(random,1664525)+1013904223)>>>0;return String.fromCharCode(32+random%2000)}).join('');
assert.equal(codec.unpack(JSON.parse(codec.compact(noise))),noise); // dictionary reset
for(const patch of [{data:''},{length:1},{length:1e9},{checksum:0},{alphabet:'aa'},{data:'\u0001'}])assert.throws(()=>codec.unpack({...JSON.parse(compact),...patch}),/compressed story/);
console.log('Storage: v1/v2 lossless round-trip, independent copies, key validation, archived episodes, quota fallback and failed-write preservation passed. '+raw.length+' → '+packed.length+' characters.');
