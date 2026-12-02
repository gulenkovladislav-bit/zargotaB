import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {mkdir,cp,readFile,writeFile,access} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const metadata=JSON.parse(await readFile(path.join(root,'package.json'),'utf8'));
const target=process.argv[2]?path.resolve(process.argv[2]):path.join(root,'dist','Zargota Battlemap.app');
try{await access(target);throw new Error(`Build output exists; choose a new path to preserve it: ${target}`);}catch(error){if(error.code!=='ENOENT')throw error;}
await mkdir(path.dirname(target),{recursive:true});
await cp(path.join(root,'node_modules/electron/dist/Electron.app'),target,{recursive:true,verbatimSymlinks:true});
const resources=path.join(target,'Contents/Resources'),appDir=path.join(resources,'app');
await mkdir(appDir,{recursive:true});
for(const name of ['desktop','src','assets','docs','scripts','index.html','package.json','README.md','AGENTS.md']){
  try{await cp(path.join(root,name),path.join(appDir,name),{recursive:true,filter:source=>!source.endsWith('build-mac.mjs')});}catch(error){if(error.code!=='ENOENT')throw error;}
}
const plist=path.join(target,'Contents/Info.plist');
try{await cp(path.join(root,'assets/app-icon.icns'),path.join(resources,'electron.icns'));}catch(error){if(error.code!=='ENOENT')throw error;}
for(const [key,value]of Object.entries({CFBundleDisplayName:'Zargota Battlemap',CFBundleName:'Zargota Battlemap',CFBundleIdentifier:'com.zargota.battlemap',CFBundleShortVersionString:metadata.version,CFBundleVersion:metadata.version})){
  execFileSync('/usr/libexec/PlistBuddy',['-c',`Set :${key} ${value}`,plist]);
}
// Local ad-hoc signing supports opening this build on the user's Mac. Distribution
// to other Macs requires the developer's own Developer ID and notarization.
execFileSync('/usr/bin/codesign',['--force','--deep','--sign','-',target],{stdio:'inherit'});
console.log(target);
