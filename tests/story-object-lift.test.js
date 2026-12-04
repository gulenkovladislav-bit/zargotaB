const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict');
let reduced=false,animations=[],listeners=new Map(),observer,root;
function element(tag){return {tag,style:{},children:[],append(...a){this.children.push(...a);},remove(){this.removed=true;},animate(frames,options){const a={frames,options,cancel(){this.cancelled=true;}};animations.push(a);return a;}};}
const source=element('button');source.dataset={tokenId:'book'};source.style.visibility='';source.getBoundingClientRect=()=>({left:100,top:300,width:200,height:200});source.querySelector=()=>({complete:true,naturalWidth:800,naturalHeight:400,alt:''});
root={querySelectorAll:()=>[source],querySelector:()=>null,appendChild(e){this.layer=e;},getBoundingClientRect:()=>({left:0,top:0,width:1200,height:900})};
const window={matchMedia:()=>({matches:reduced}),addEventListener(k,f){listeners.set(k,f);},removeEventListener(k){listeners.delete(k);}};
const context={window,document:{createElement:element},getComputedStyle:e=>({transform:e.style.transform,width:e.style.width,height:e.style.height,opacity:e.style.opacity}),MutationObserver:class{constructor(f){this.callback=f;observer=this;}observe(){}disconnect(){this.disconnected=true;}}};
vm.runInNewContext(fs.readFileSync('story-object-lift.js','utf8'),context);const api=window.ZargotaStoryObjectLift,node={id:'inspect',image:'book.png',objectInspection:{tokenId:'book',tilt:-2}};
const box=api.contain({left:100,top:300,width:200,height:200},800,400);assert.deepEqual(JSON.parse(JSON.stringify(box)),{x:100,y:350,width:200,height:100});
let lift=api.open(root,node);assert.equal(source.style.visibility,'hidden');assert.equal(animations[1].frames.length,3,'Lift follows an arced path');
let returned=0;lift.close(()=>returned++);const finish=animations.at(-1);lift.close(()=>returned++);finish.onfinish();assert.equal(returned,1);assert.equal(source.style.visibility,'');assert(root.layer.removed);assert(observer.disconnected);assert.equal(listeners.size,0);
animations=[];lift=api.open(root,node);lift.dispose();for(const a of animations)assert(a.cancelled);assert.equal(source.style.visibility,'');
reduced=true;animations=[];lift=api.open(root,node);assert.equal(animations.length,0);lift.close(()=>returned++);assert.equal(returned,2);assert.equal(source.style.visibility,'');
reduced=false;lift=api.open(root,node);lift.close(()=>returned++);listeners.get('resize')();assert.equal(returned,3);assert.equal(source.style.visibility,'');
console.log('PASS: contain geometry, lift arc, early/double return, cancellation, reduced motion and resize during return');
