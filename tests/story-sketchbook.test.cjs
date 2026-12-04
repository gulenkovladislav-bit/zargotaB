const assert=require('node:assert/strict'),fs=require('fs'),vm=require('vm');
let queue=[],time=0,draws=[];
function el(tag){return{tag,style:{},classList:{add(){},remove(){},toggle(){}},children:[],setAttribute(k,v){this[k]=v;},append(...nodes){this.children.push(...nodes);},appendChild(n){this.children.push(n);},replaceChildren(...nodes){this.children=nodes;},remove(){this.removed=true;},getAnimations(){return[];},animate(){return{finished:Promise.resolve()};},getContext(){return{drawImage(...a){draws.push(a);},clearRect(){},save(){},restore(){},translate(){},scale(){},stroke(){}};}};}
class Image{constructor(){Object.assign(this,el('img'));this.naturalWidth=3840;this.naturalHeight=2160;}decode(){return Promise.resolve();}}
const window={ZargotaI18n:{getLocale:()=> 'uk'}};
vm.runInNewContext(fs.readFileSync('story-sketchbook.js','utf8'),{window,document:{createElement:el},Image,Path2D:class{},performance:{now:()=>time},requestAnimationFrame:fn=>(queue.push(fn),queue.length),cancelAnimationFrame(){}});
const tick=(elapsed=1000)=>{time+=elapsed;const q=queue;queue=[];q.forEach(fn=>fn(time));};
const click=b=>b.onclick({stopPropagation(){}});
async function testGuidedLecture(cover) {
  const entries = [2,3,2,3].map((count, spread) => ({
    passages: Array.from({length:count}, (_, beat) => ({text:spread+'/'+beat}))
  }));
  const layer = el('div');
  const pages = entries.map((_, index) => 'assets/stories/objects/lin-in/textbook-01/spread-0'+(index+1)+'.webp');
  entries[1].passages[2].allowInk=true;
  entries[2].passages[1].allowInk=true;
  entries[3].passages[2].allowInk=true;
  let inkOpen=false, canWrite, hold, write, currentStrokes, opens=0, updates=0;
  window.ZargotaBookInk = {
    render(){},inkSpent(strokes){return strokes.reduce((sum,s)=>sum+s.ink,0);},
    open(options){
      assert.equal(inkOpen,false);inkOpen=true;opens++;
      hold=options.onHeldChange;canWrite=options.canWrite;currentStrokes=options.strokes;
      write=ink=>{if(canWrite()){currentStrokes.push({ink});options.onInkSpent(ink);}};
      const close=()=>{inkOpen=false;};
      close.setPage=(paper,strokes)=>{currentStrokes=strokes;};
      return close;
    }
  };
  let lines, showBeat, beat, finishes=0;
  const visited=[];
  function show(index) {
    beat=index;
    showBeat(index);
    visited.push(lines[index].text);
  }
  const reader=window.ZargotaStorySketchbook.open(layer,cover,{pages,entries},false,{
    progress:{},
    onLecture(passages,onBeat){lines=passages;showBeat=onBeat;show(0);},
    nextLecture(){if(beat+1>=lines.length)return false;show(beat+1);return true;},
    backLecture(){if(!beat)return false;show(beat-1);return true;},
    onPutBack(){assert.fail('A guided lecture cannot be put back early');},
    onAnswersChanged(){updates++;},
    onFinishLecture(){finishes++;}
  });
  const actions=()=>{const host=el('div');reader.appendAnswers(host);return host.children;};
  function visibleButtons(node) {
    if(node.hidden||node.removed||node.style?.display==='none')return [];
    return node.tag==='button'?[node]:node.children.flatMap(visibleButtons);
  }
  await reader.show();
  for(let spread=0;spread<entries.length;spread++){
    assert.equal(visited.at(-1),spread+'/0','Turning starts with the first spoken line');
    assert.equal(inkOpen,true,'The quill can be picked up while the rector speaks');
    assert.equal(canWrite(),false,'Playing with the quill during narration cannot mark the page');
    write(150);assert.equal(currentStrokes.length,0);
    assert.equal(visibleButtons(layer).length,0,'There are no separate book navigation or early exit buttons');
    if(spread===1){
      reader.nextReading();reader.backReading();
      assert.equal(visited.at(-1),'1/0','Dialogue back returns to the previous spoken line within the spread');
    }
    for(let i=1;i<entries[spread].passages.length;i++){
      assert.equal(actions().length,0,'Turning is gated by the end of the current dialogue');
      assert.equal(finishes,0);
      reader.nextReading();
      assert.equal(visited.at(-1),spread+'/'+i);
    }
    assert.equal(canWrite(),false,'The last reaction only offers to draw');
    let choices=actions();
    if(spread<entries.length-1){
      assert.equal(choices.length,1);
      if(spread){
        assert.equal(choices[0].textContent,'Розмалювати');
        const before=updates;click(choices[0]);assert(canWrite());assert.equal(updates,before+1);
        assert.equal(actions().length,0,'Taking and dipping the quill do not enable a turn');
        hold(true);
        write(120);
        reader.backReading();
        assert(canWrite(),'Back cannot interrupt a drawing with the pen in hand');
        assert.equal(actions().length,0,'Even a long stroke cannot turn the page while the pen is held');
        hold(false);
        assert.equal(actions().length,0,'Putting down the pen at the former threshold preserves unfinished work');
        hold(true);write(29);hold(false);
        assert.equal(actions().length,0,'The new threshold is cumulative');
        hold(true);write(1);hold(false);
        assert.equal(actions()[0].textContent,'Перегорнути сторінку');
        hold(true);
        assert.equal(actions().length,0,'Picking the pen up again suspends the turn');
        hold(false);
        choices=actions();
      }
      assert.equal(choices[0].textContent,'Перегорнути сторінку');
      reader.nextReading();
      assert.equal(visited.at(-1),spread+'/'+(entries[spread].passages.length-1),'Advance cannot bypass the explicit page turn');
      click(choices[0]);assert.equal(canWrite(),false);assert(inkOpen);
      tick(700);assert.equal(actions().length,0,'The page is still turning after the former 680ms duration');
      tick();
    }else{
      assert.equal(choices.length,1);assert.equal(choices[0].textContent,'Розмалювати');
      assert.equal(finishes,0,'Displaying the last passage leaves time to read it');
      reader.nextReading();
      reader.nextReading();
      assert.equal(finishes,1,'Ordinary advance finishes exactly once after the final line');
    }
  }
  reader.dispose();
  assert.equal(inkOpen,false);
  assert.equal(opens,1,'The same held quill and its ink carry through dialogue, drawing and page turns');
}

function testDeskSpread() {
  const img=el('img'), token={querySelector:s=>s==='img'?img:null};
  const book={pages:['first.webp','last.webp'],entries:[{},{}]};
  img.src='desk.webp';
  window.ZargotaStorySketchbook.showDeskPage(token,book,{});
  assert.equal(img.src,'desk.webp');
  window.ZargotaStorySketchbook.showDeskPage(token,book,{finished:true});
  assert.equal(img.src,'last.webp','An older completed run keeps the final print on the desk');
  img.after=layer=>{img.overlay=layer;};
  const marks=[{ink:13}];
  let drawn;
  window.ZargotaBookInk={render(_ctx,strokes){drawn=strokes;}};
  window.ZargotaStorySketchbook.showDeskPage(token,book,{deskPage:1,freeInk:{pages:{0:[{ink:70}],1:marks}}});
  assert.equal(drawn,marks,'Only strokes from the returned spread belong on the desk');
  assert.equal(img.overlay.className,'zg-desk-book-ink');
  delete window.ZargotaBookInk;
}

async function testInventoryCoverHandoff() {
  const cover=new Image(), scales=[];
  cover.naturalWidth=1145;cover.naturalHeight=1374;
  cover.style.width=cover.style.height='480px';
  cover.getBoundingClientRect=()=>({left:300,top:10,width:480,height:480});
  const ctx=el('canvas').getContext();
  ctx.scale=(x,y)=>scales.push([x,y]);
  ctx.rotate=()=>{};
  const surface=el('canvas');
  surface.getContext=()=>ctx;
  surface.getBoundingClientRect=()=>({left:0,top:0,width:1024,height:612});
  const runtime={};
  vm.runInNewContext(fs.readFileSync('story-sketchbook.js','utf8'),{
    window:runtime,document:{createElement:tag=>tag==='canvas'?surface:el(tag)},Image,
    getComputedStyle:img=>img.style,DOMMatrixReadOnly:class{a=1;b=0;},
    performance:{now:()=>0},requestAnimationFrame(){},cancelAnimationFrame(){}
  });
  const reader=runtime.ZargotaStorySketchbook.open(el('div'),cover,{insideCover:'lining',pages:['page']},false);
  await reader.show();
  const [, , , width,height]=draws.find(call=>call[0]===cover);
  const [sx,sy]=scales[0];
  assert.equal(sx,sy,'The initial board transform is uniform, including for a square bag icon');
  assert(Math.abs(width*sx-400)<.001 && Math.abs(height*sy-480)<.001,
    'First book-opening frame matches the 400×480 cover painted inside its 480×480 lift');
  reader.dispose();
}

(async()=>{
testDeskSpread();
await testInventoryCoverHandoff();
const layer=el('div'),cover=el('img'),progress={},calls=[],busy=[];
cover.decode=()=>Promise.resolve();
const cfg={title:'Учебник',titleUk:'Підручник',pages:['a','b','c','d'],entries:[
{passages:[{text:'first'}]},
{passages:[{text:'second'},{text:'second-last'}],choices:[{id:'ink',label:'Нарисовать',labelUk:'Намалювати',strokes:['M0 0L1 1']},{id:'intact',label:'Оставить',labelUk:'Залишити'}]},
{passages:[{text:'third'}]},
{passages:[{text:'queen'}],choices:[{id:'intact',label:'Оставить',labelUk:'Залишити'}]}]};
const open=()=>window.ZargotaStorySketchbook.open(layer,cover,cfg,false,{progress,onPage:(p,i,n)=>calls.push([p.text,i,n]),onBusy:b=>busy.push(b)});
let book=open();await book.show();assert.deepEqual(calls.at(-1),['first',0,0]);
const reader=layer.children.at(-1),stage=reader.children[0];assert.equal(reader['aria-label'],'Підручник');
book.nextReading();const canvas=stage.children[0];assert.equal(canvas.width/canvas.height,16/9,'Curl keeps the book aspect ratio');
book.nextReading();tick();assert.deepEqual(calls.at(-1),['second',1,0],'Repeated key does not skip a spread during animation');
book.nextReading();assert.equal(calls.at(-1)[0],'second-last');
const answers=el('div');book.appendAnswers(answers);assert.equal(answers.children.length,2);click(answers.children[0]);assert.equal(progress[1],'ink');assert.equal(stage.children[0].tag,'canvas');
book.nextReading();tick();book.backReading();tick();assert.equal(stage.children[0].tag,'canvas','Marks survive forward/backward page turns');
book.dispose();book=open();await book.show();book.nextReading();tick();assert.equal(stage.removed,undefined);assert.equal(progress[1],'ink','Reopening retains choices within the run');
book.nextReading();book.nextReading();tick();book.nextReading();tick();assert.equal(calls.at(-1)[0],'queen');
const last=el('div');book.appendAnswers(last);click(last.children[0]);assert.equal(progress[3],'intact');assert.equal(layer.children.at(-1).children[0].children[0].tag,'img','Leaving queen intact never paints on her image');
book.backReading();book.dispose();tick();assert.equal(layer.children.at(-1).removed,true,'Closing mid-turn cancels pending rendering');
const album=window.ZargotaStorySketchbook.open(el('div'),cover,{pages:['a']},true);await album.show();assert.equal(album.nextReading(),false,'Ordinary album keeps normal dialogue navigation');album.dispose();
assert(busy.includes(true)&&busy.includes(false));await testGuidedLecture(cover);console.log('PASS: book ratio, locked navigation, bilingual choices, marks/revisit, intact queen, disposal, album compatibility, guided lecture progression');
})().catch(e=>{console.error(e);process.exitCode=1;});
