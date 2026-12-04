// Development-only: render the code-native SVG, then package macOS icon sizes.
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {readFile,mkdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/playwright');
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),dir=path.join(root,'test-results/icon.iconset');
await mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_PATH||'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});
try{
 const page=await browser.newPage({viewport:{width:1024,height:1024},deviceScaleFactor:1});
 await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block}</style>${await readFile(path.join(root,'assets/app-icon.svg'),'utf8')}`);
 await page.screenshot({path:path.join(dir,'icon_512x512@2x.png'),omitBackground:true});
}finally{await browser.close();}
for(const size of [16,32,128,256,512])for(const scale of [1,2]){
 const target=path.join(dir,`icon_${size}x${size}${scale===2?'@2x':''}.png`);
 if(size===512&&scale===2)continue;
 execFileSync('/usr/bin/sips',['-z',String(size*scale),String(size*scale),path.join(dir,'icon_512x512@2x.png'),'--out',target],{stdio:'ignore'});
}
execFileSync('/usr/bin/iconutil',['-c','icns',dir,'-o',path.join(root,'assets/app-icon.icns')]);
console.log('assets/app-icon.icns');
