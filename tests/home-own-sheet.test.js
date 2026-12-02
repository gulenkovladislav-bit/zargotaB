'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const core=require('../persistent-character-core');
const source=fs.readFileSync(path.join(__dirname,'../persistent-characters.js'),'utf8');

function mount({role='visitor',accounts={},heroes=[],available=true,online=true,packet=null,identity={sheetId:'mine'}}={}){
  const uid='test-user',listeners={},pages=[],sheets=[],views=[],windows=[],nodes=new Map();
  let reads=0,notify;
  const api={
    uid:()=>uid,login:async()=>identity,account:async()=>({role:'player'}),
    list:async()=>({mine:'player'}),meta:async()=>({playerUid:uid}),
    watch:(id,fn)=>{notify=fn;return ()=>{};},read:async()=>{reads++;return typeof packet==='function'?packet():packet;},
    watchMeta:()=>()=>{},watchLastSeen:()=>()=>{},presence:()=>()=>{}
  };
  const saved={enabled:role!=='visitor',activeUid:uid,identities:{[uid]:{role}},accounts:{[uid]:accounts}};
  const w={
    characters:heroes,ZargotaPersistentCore:core,
    ZargotaPersistentCache:{read:async()=>saved,write:async()=>{}},
    ZargotaPersistentTransport:{available:()=>available,start:async()=>api},
    ZargotaCharacterStore:{saveCharacter:async()=>({ok:true})},
    ZargotaAccountViews:{accounts:()=>'<p>master roster</p>',mine:()=>'<p>linked sheets</p>',login:()=>'<input id="persistent-login-code">'},
    addEventListener(){},showPage:p=>pages.push(p),showCharView:v=>views.push(v),openCharSheet:id=>sheets.push(id)
  };
  const document={
    addEventListener:(name,fn)=>listeners[name]=fn,body:{appendChild:el=>{nodes.set(el.id,el);windows.push(el);}},
    querySelector:()=>null,getElementById:id=>nodes.get(id)||null,
    createElement:()=>({setAttribute(){},addEventListener(){},querySelector(){return null;},classList:{add(){}},showModal(){this.open=true;},close(){this.open=false;}})
  };
  vm.runInNewContext(source,{window:w,document,navigator:{onLine:online},localStorage:{getItem:()=>null},setTimeout,clearTimeout});
  return {pages,sheets,views,windows,w,notify:()=>notify?.(packet),reads:()=>reads,
    async click(){const b={dataset:{pcAction:'own-sheet'},disabled:false};listeners.click({target:{closest:()=>b},preventDefault(){}});await new Promise(resolve=>setImmediate(resolve));}
  };
}

test('home offers guests the code form and routes to the local roster when sign-in is unavailable',async()=>{
  const guest=mount();await guest.click();
  assert.match(guest.windows[0].innerHTML,/id="persistent-login-code"/);
  for(const opts of [{available:false},{online:false}]){
    const f=mount(opts);await f.click();assert.deepEqual(f.pages,['characters']);assert.deepEqual(f.views,['list']);assert.equal(f.windows.length,0);
  }
});

test('remembered player opens only the assigned sheet even offline; a master sees the roster',async()=>{
  const heroes=[{id:1,name:'Another'},{id:2,name:'Mine'}];
  const accounts={old:{localId:1,allowed:false,role:'player',base:{}},mine:{localId:2,allowed:true,role:'player',base:{}}};
  const f=mount({role:'player',accounts,heroes,online:false});await f.click();
  assert.deepEqual(f.sheets,[2]);assert.equal(f.reads(),0);
  const gm=mount({role:'admin',accounts:{},online:false});await gm.click();
  assert.match(gm.windows[0].innerHTML,/master roster/);
});

test('slow first snapshot loads and opens one assigned sheet even if the watch also fires',async()=>{
  const packet={characterJson:JSON.stringify({id:31,name:'New'}),revision:1},f=mount({packet});
  await f.w.ZargotaPersistentCharacters.login('test');
  f.notify();await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(f.sheets,[31]);assert.equal(f.w.characters.filter(c=>c.id===31).length,1);
});

test('dismissing the first-open dialog prevents delayed navigation',async()=>{
  const origin={open:true,close(){this.open=false;}};
  let started,finish;
  const reading=new Promise(resolve=>{started=resolve;});
  const f=mount({packet:()=>{started();return new Promise(resolve=>{finish=resolve;});}});
  const login=f.w.ZargotaPersistentCharacters.login('test',origin);
  await reading;origin.close();
  finish({characterJson:JSON.stringify({id:31,name:'New'}),revision:1});
  await login;assert.deepEqual(f.sheets,[]);
});
