'use strict';
// Serve the real application on a separate local origin with disposable fixtures.
// No live account connection; this script is not imported by the published app.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const port = Number(process.env.ZG_PREVIEW_PORT) || 18805;
const heroes = JSON.parse(fs.readFileSync(path.join(root, 'data/campaign-heroes.v1.json'), 'utf8')).heroes;
const preparation=JSON.parse(fs.readFileSync(path.join(root,'lore/path-preparation-20261204.json'),'utf8'));
for(const entry of preparation.heroes){const hero=heroes.find(h=>h.campaignKey===entry.campaignKey);if(hero)hero.narrativePath={visions:entry.visions};}
const fixture = JSON.stringify(heroes).replace(/</g, '\\u003c');
const bootstrap = `<script>
localStorage.setItem('grimoire_chars',JSON.stringify(${fixture}));
window.addEventListener('load',async function(){
  await window.zgCharacterLoadPromise;
  var until=Date.now()+60000;
  while(Date.now()<until){
    var splash=document.getElementById('zg-data-loader-splash');
    if(!splash||getComputedStyle(splash).display==='none'||splash.hidden)break;
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  // The application restores its last page in a later load callback. Let that
  // finish before entering the preview, including after a phone/desktop resize.
  await new Promise(resolve=>setTimeout(resolve,700));
  var heroKey=new URLSearchParams(location.search).get('hero')||'lin-yin';
  var hero=window.characters.find(c=>c.campaignKey===heroKey);
  if(!hero)return;
  var preview=new URLSearchParams(location.search).get('view');
  if(preview==='bestiary'){
    var beast=beasts.find(b=>String(b.id)==='1775678137839.5496');
    showPage('bestiary');if(beast)openBeastDetail(beast.id,'skills');return;
  }
  window._charSheetTab=preview==='skills'?'skills':'lore';
  if(innerWidth>=900){
    zgIrlSessionStart();showPage('gm-table');
    document.querySelector('[data-gm-open="'+heroKey+'"]')?.click();
    document.querySelector('.zg-gm-sheet-host .zgmo-nav button:'+(preview==='skills'?'nth-child(2)':'last-child'))?.click();
  }else{showPage('characters');openCharSheet(hero.id);}
});
</script>`;
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.jpg':'image/jpeg','.jpeg':'image/jpeg','.woff2':'font/woff2','.mp3':'audio/mpeg','.ogg':'audio/ogg','.wav':'audio/wav'};
const server = http.createServer((req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Security-Policy', "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; connect-src 'self'; frame-src 'none'; object-src 'none'");
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return;}
  let name;
  try{name=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);}catch(_){res.writeHead(400);res.end();return;}
  if(name==='/'||name==='/index.html'){
    const html=fs.readFileSync(path.join(root,'index.html'),'utf8').replace('<head>','<head>'+bootstrap);
    res.writeHead(200,{'Content-Type':mime['.html']});res.end(req.method==='HEAD'?'':html);return;
  }
  const file=path.resolve(root,'.'+name);
  if(!file.startsWith(root+path.sep)||name.split('/').some(part=>part.startsWith('.'))){res.writeHead(403);res.end();return;}
  fs.stat(file,(error,stat)=>{
    if(error||!stat.isFile()){res.writeHead(404);res.end();return;}
    res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});
    if(req.method==='HEAD'){res.end();return;}
    fs.createReadStream(file).pipe(res);
  });
});
server.listen(port,'127.0.0.1',()=>console.log('Local Lin’In path preview: http://127.0.0.1:'+port+'/ (isolated fixtures, remote connections blocked)'));
