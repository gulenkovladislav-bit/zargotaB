const {app,BrowserWindow,dialog,screen,Menu,powerSaveBlocker,nativeImage}=require('electron');
const path=require('node:path');
const fs=require('node:fs/promises');
const {pathToFileURL}=require('node:url');

app.setName('Zargota Battlemap');
if(process.env.ZARGOTA_BATTLEMAP_DATA)app.setPath('userData',path.resolve(process.env.ZARGOTA_BATTLEMAP_DATA));
const single=app.requestSingleInstanceLock();
if(!single){app.quit();}else{
let editor,player,service,sleepBlocker,quitting=false,started=false;
const root=path.resolve(__dirname,'..');
const local={
 ru:{title:'Zargota · Живые карты',player:'Zargota · Игровое поле',save:'Сохранить карту с эффектами',open:'Открыть карту с эффектами',filter:'Карта Zargota',startup:'Не удалось открыть Zargota Battlemap',quit:'Выйти',edit:'Правка',view:'Вид',window:'Окно'},
 uk:{title:'Zargota · Живі мапи',player:'Zargota · Ігрове поле',save:'Зберегти мапу з ефектами',open:'Відкрити мапу з ефектами',filter:'Мапа Zargota',startup:'Не вдалося відкрити Zargota Battlemap',quit:'Вийти',edit:'Редагування',view:'Вигляд',window:'Вікно'}
};
async function language(){try{return(await editor.webContents.executeJavaScript('document.documentElement.lang')).startsWith('uk')?'uk':'ru';}catch{return app.getLocale().startsWith('uk')?'uk':'ru';}}
function secure(win){
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  win.webContents.on('will-navigate',(event,url)=>{if(!url.startsWith(service.baseUrl+'/'))event.preventDefault();});
  win.webContents.session.setPermissionRequestHandler((_contents,_permission,callback)=>callback(false));
}
function displayList(){const primary=screen.getPrimaryDisplay().id;return screen.getAllDisplays().map(d=>({id:String(d.id),label:d.label||(d.internal?'MacBook':'HDMI'),width:d.bounds.width,height:d.bounds.height,scaleFactor:d.scaleFactor,rotation:d.rotation,internal:d.internal,primary:d.id===primary}));}
function workspaceRequest(argv){
  if(argv.includes('--fog-tool'))return {tool:'fog-zone'};
  if(argv.includes('--show-console'))return {section:'show'};
  const mapId=argv.find(arg=>/^--library-map=[0-9a-f-]{36}$/i.test(arg))?.slice('--library-map='.length);
  if(!mapId&&!argv.includes('--library'))return null;
  const variantId=argv.find(arg=>/^--library-stage=[0-9a-f-]{36}$/i.test(arg))?.slice('--library-stage='.length);
  return {section:'library',mapId:mapId||'',variantId:variantId||''};
}
let pendingWorkspace=workspaceRequest(process.argv);
async function makeEditor(){
  const l=local[service.read().uiLocale||'ru'];
  const laptop=screen.getAllDisplays().find(d=>d.internal);
  const area=laptop?.workArea;
  const width=area?Math.min(1480,area.width):1480,height=area?Math.min(960,area.height):960;
  const position=area?{x:area.x+Math.round((area.width-width)/2),y:area.y+Math.round((area.height-height)/2)}:{};
  editor=new BrowserWindow({...position,width,height,minWidth:1060,minHeight:700,title:l.title,backgroundColor:'#0a0806',autoHideMenuBar:true,show:false,webPreferences:{contextIsolation:true,nodeIntegration:false,sandbox:true,backgroundThrottling:false}});
  const requested=pendingWorkspace;pendingWorkspace=null;
  const workspaceQuery=requested?'&'+new URLSearchParams(requested):'';
  secure(editor);await editor.loadURL(service.url()+workspaceQuery);editor.setTitle(l.title+' · '+app.getVersion());editor.show();
  editor.on('closed',()=>{editor=null;if(player&&!player.isDestroyed())player.close();});
}
async function present(display){
  const d=screen.getAllDisplays().find(item=>String(item.id)===String(display.id));if(!d)throw new Error('DISPLAY_NOT_FOUND');
  if(player && !player.isDestroyed() && String(service.read().presentation.displayId)===String(d.id)){
    if(player.isMinimized())player.restore();
    player.showInactive();
    return;
  }
  if(player&&!player.isDestroyed()){const previous=player;player=null;previous.close();}
  const windowed=d.internal;
  player=new BrowserWindow({x:d.bounds.x+(!windowed?0:60),y:d.bounds.y+(!windowed?0:60),width:windowed?Math.min(1100,d.bounds.width-100):d.bounds.width,height:windowed?Math.min(680,d.bounds.height-120):d.bounds.height,frame:windowed,title:local[await language()].player,backgroundColor:'#000000',show:false,autoHideMenuBar:true,webPreferences:{contextIsolation:true,nodeIntegration:false,sandbox:true,backgroundThrottling:false}});
  secure(player);const win=player;
  win.on('closed',()=>{if(player===win){player=null;if(sleepBlocker!==undefined&&powerSaveBlocker.isStarted(sleepBlocker))powerSaveBlocker.stop(sleepBlocker);sleepBlocker=undefined;if(!quitting)service.closePresentation().catch(console.error);}});
  await win.loadURL(service.url('player')+'&displayId='+encodeURIComponent(d.id));
  if(!windowed){win.setBounds(d.bounds);win.setSimpleFullScreen(true);}
  win.showInactive();if(sleepBlocker===undefined)sleepBlocker=powerSaveBlocker.start('prevent-display-sleep');
}
async function save(bundle){
  const l=local[await language()];const result=await dialog.showSaveDialog(editor,{title:l.save,defaultPath:`${bundle.project.name}.zargotamap`,filters:[{name:l.filter,extensions:['zargotamap']}],properties:['createDirectory','showOverwriteConfirmation']});
  if(result.canceled)return {canceled:true};
  const {atomicJson}=await import('./assets.mjs');await atomicJson(result.filePath,bundle);return {saved:true,path:result.filePath};
}
async function open(){
  const l=local[await language()];const result=await dialog.showOpenDialog(editor,{title:l.open,filters:[{name:l.filter,extensions:['zargotamap','json']}],properties:['openFile']});
  if(result.canceled)return null;const filename=result.filePaths[0],stat=await fs.stat(filename);
  if(stat.size>360*1024*1024)throw new Error('BUNDLE_TOO_LARGE');return JSON.parse(await fs.readFile(filename,'utf8'));
}
async function capture(target){
  const win=target==='player'?player:target==='editor'?editor:null;
  if(!win||win.isDestroyed())throw new Error('WINDOW_NOT_OPEN');
  const snapshot=service.read(),expected=target==='editor'?(snapshot.preview?.project||snapshot.project):snapshot.presentation.project;
  const previewId=target==='editor'?(snapshot.preview?.id||null):null,deadline=Date.now()+15000;
  let ready=false;
  while(Date.now()<deadline){
    const rendered=await win.webContents.executeJavaScript('window.ZargotaBattlemapUI?.getRenderedState?.() || null');
    if(rendered?.ready&&rendered.projectId===(expected?.id||null)&&rendered.revision===(expected?.revision??null)&&rendered.previewId===previewId&&rendered.sequence>=snapshot.sequence){ready=true;break;}
    await new Promise(resolve=>setTimeout(resolve,50));
  }
  if(!ready)throw new Error('CAPTURE_NOT_READY');
  await win.webContents.executeJavaScript('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
  return (await win.webContents.capturePage()).toPNG();
}
async function validateImage(bytes,info){
  const image=nativeImage.createFromBuffer(bytes);
  if(!image.isEmpty()){const size=image.getSize();if(size.width!==info.width||size.height!==info.height)throw new Error('INVALID_IMAGE');return;}
  // NativeImage does not decode WebP on macOS. Validate using the same Chromium
  // decoder that displays the map, in an isolated, short-lived offscreen window.
  if(info.mime!=='image/webp')throw new Error('INVALID_IMAGE');
  const validator=new BrowserWindow({width:1,height:1,show:false,webPreferences:{offscreen:true,nodeIntegration:false,contextIsolation:true,sandbox:true}});
  validator.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  try{
    await validator.loadURL('about:blank');
    const base64=bytes.toString('base64');
    const result=await validator.webContents.executeJavaScript(`(async()=>{try{const raw=atob(${JSON.stringify(base64)});const data=Uint8Array.from(raw,c=>c.charCodeAt(0));const bitmap=await createImageBitmap(new Blob([data],{type:'image/webp'}));const size={width:bitmap.width,height:bitmap.height};bitmap.close();return size;}catch{return null;}})()`);
    if(!result||result.width!==info.width||result.height!==info.height)throw new Error('INVALID_IMAGE');
  }finally{if(!validator.isDestroyed())validator.destroy();}
}
function focusEditor(){
  if(!editor||editor.isDestroyed())return false;
  if(editor.isMinimized())editor.restore();
  editor.show();editor.focus();
  return true;
}
function editorCommand(action){
  if(!focusEditor())return;
  const selector=JSON.stringify('[data-action="'+action+'"]');
  // Use the toolbar's normal action and leave any active confirmation in place.
  editor.webContents.executeJavaScript(`if (!document.querySelector('dialog[open]')) document.querySelector(${selector})?.click()`,true).catch(console.error);
}
function updateMenu(locale){
  const l=local[locale],uk=locale==='uk';
  const command=(id,label,accelerator)=>({id,label,accelerator,click:()=>editorCommand(id)});
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {label:'Zargota Battlemap',submenu:[{role:'about'},{type:'separator'},{role:'hide'},{role:'hideOthers'},{type:'separator'},{role:'quit',label:l.quit}]},
    {label:'Файл',submenu:[
      command('library',uk?'Мої мапи':'Мои карты','CmdOrCtrl+O'),
      command('library-save',uk?'Зберегти в бібліотеку':'Сохранить в библиотеку','CmdOrCtrl+S'),
      {type:'separator'},
      command('import',uk?'Імпортувати зображення…':'Импортировать изображение…','CmdOrCtrl+Shift+I'),
      command('open',uk?'Відкрити файл .zargotamap…':'Открыть файл .zargotamap…','CmdOrCtrl+Shift+O'),
      command('save',uk?'Експортувати файл .zargotamap…':'Экспортировать файл .zargotamap…','CmdOrCtrl+Shift+S')
    ]},
    {label:l.edit,submenu:[{role:'cut'},{role:'copy'},{role:'paste'},{role:'selectAll'}]},
    {label:l.view,submenu:[{role:'togglefullscreen'}]},
    {label:l.window,submenu:[{role:'minimize'},{role:'front'}]}
  ]));
  if(editor&&!editor.isDestroyed())editor.setTitle(l.title+' · '+app.getVersion());
  if(player&&!player.isDestroyed())player.setTitle(l.player);
}
app.on('second-instance',(_event,argv)=>{
  const requested=workspaceRequest(argv);
  if(requested===null){focusEditor();return;}
  if(!focusEditor()||!started){pendingWorkspace=requested;return;}
  openWorkspace(requested);
});
function openWorkspace(request){
  if(request.tool==='fog-zone'){
    editor.webContents.executeJavaScript("window.dispatchEvent(new Event('zargota-open-fog-tool'))",true).catch(console.error);
  }else if(request.section==='show'){
    editor.webContents.executeJavaScript("if (!document.querySelector('dialog[open]')) document.querySelector('[data-mode=play]')?.click()",true).catch(console.error);
  }else{
    editor.webContents.executeJavaScript(`window.dispatchEvent(new CustomEvent('zargota-open-library',{detail:${JSON.stringify(request)}}))`,true).catch(console.error);
  }
}
app.whenReady().then(async()=>{
  const {createService}=await import(pathToFileURL(path.join(__dirname,'service.mjs')).href);
  service=await createService({dataDir:app.getPath('userData'),staticDir:root,hooks:{displays:displayList,present,save,open,capture,validateImage,languageChanged:updateMenu,closePresentation:()=>{if(player&&!player.isDestroyed())player.close();}}});
  updateMenu(service.read().uiLocale||'ru');
  screen.on('display-added',()=>service.emit());screen.on('display-metrics-changed',()=>service.displaysChanged().catch(console.error));
  screen.on('display-removed',async(_event,display)=>{if(String(service.read().presentation.displayId)===String(display.id))await service.closePresentation();service.emit();});
  await makeEditor();started=true;
  if(pendingWorkspace!==null){openWorkspace(pendingWorkspace);pendingWorkspace=null;}
  const {loadStarterLibrary}=await import('./starter-library.mjs');
  await loadStarterLibrary(service,root);
  app.on('activate',()=>{if(!editor)makeEditor();});
}).catch(error=>{console.error(error);dialog.showErrorBox(local[app.getLocale().startsWith('uk')?'uk':'ru'].startup,String(error.message));app.quit();});
app.on('window-all-closed',()=>{if(started)app.quit();});
app.on('before-quit',event=>{if(service&&!quitting){event.preventDefault();quitting=true;service.close().finally(()=>app.quit());}});
}
