const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const window={ZargotaMinigames:{register(){}}};vm.runInNewContext(fs.readFileSync('story-root-pull.js','utf8'),{window});
const {createState,step}=window.ZargotaRootPull;
function run(s,input,seconds){for(let i=0;i<seconds*60;i++)step(s,input,1/60);}
function loosen(s){for(let n=0;n<10;n++){const direction=n%2?-1:1;for(let i=0;i<65;i++){const target=(n? -direction*.72:0)+(direction*.72-(n?-direction*.72:0))*Math.min(1,i/50);step(s,{held:true,x:target,y:0},1/60);}}}
test('alternating careful motion loosens, then lifting succeeds',()=>{const s=createState();loosen(s);assert.equal(s.loose,1);assert.equal(s.result,null);run(s,{held:true,x:0,y:.85},3);assert.equal(s.result,'success');});
test('one side or idle cannot farm progress',()=>{const s=createState();run(s,{held:true,x:.7,y:0},12);assert.equal(s.loose,.125);run(s,{held:false,x:0,y:0},12);assert.equal(s.loose,.125);});
test('pulling before loosening breaks; no extraction',()=>{const s=createState();run(s,{held:true,x:0,y:1.2},2);assert.equal(s.result,'failed');assert.equal(s.lift,0);});
test('releasing relaxes strain without undoing loosened soil',()=>{const s=createState();run(s,{held:true,x:.7,y:0},1);run(s,{held:true,x:0,y:1},.5);const strain=s.strain;assert(strain>0);run(s,{held:false,x:0,y:0},3);assert(s.strain<strain);assert.equal(s.loose,.125);assert.equal(s.result,null);});
test('fast alternating jerks break instead of awarding food',()=>{const s=createState();for(let i=0;i<480;i++)step(s,{held:true,x:i%12<6?1.4:-1.4,y:0},1/60);assert.equal(s.result,'failed');assert(s.loose<1);});
