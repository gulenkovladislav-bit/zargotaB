const fs=require('fs'),assert=require('node:assert/strict'),vm=require('node:vm');
const css=fs.readFileSync('story-timeline.css','utf8'),js=fs.readFileSync('story-timeline.js','utf8');
assert(!css.includes('height:auto!important;min-height:0!important;max-height:none!important'));
assert(!css.includes('width:1920px!important'));
assert(!css.includes('width:calc(210px * var(--portrait-size,1))'),'Do not scale portrait twice');
assert(js.includes('ZargotaStoryDialogueLayout?.fit(dialogueRoot,caption,data,reply)'));
assert(js.includes("rest.style.visibility='hidden'"));assert(js.includes('rest.textContent=tx.rest'));
const window={};vm.runInNewContext(fs.readFileSync('story-dialogue-layout.js','utf8'),{window,innerHeight:900});
let height;const panel={style:{setProperty(k,v){if(k==='--dialogue-block-height')height=v;}}};
for(const data of [{},{presentation:{panelHeight:240}}]){window.ZargotaStoryDialogueLayout.fit({clientHeight:900},panel,data,{});assert.equal(height,'240px');}
window.ZargotaStoryDialogueLayout.fit({clientHeight:400},panel,{},{});assert.equal(height,'184px','Responsive cap shared with regular dialogue');
vm.runInNewContext(fs.readFileSync('story-presentation.js','utf8'),{window});assert.equal(window.ZargotaStoryPresentation.resolve({},{}).frameSize,1.2);
console.log('PASS: shared 240px dialogue default, responsive cap, portrait scale and reserved text');
