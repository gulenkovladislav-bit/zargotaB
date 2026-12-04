#!/usr/bin/env node
'use strict';
// Offline validation only. Browser apply is documented in GM_MAP_AUTHORING.md.
const fs=require('node:fs'),model=require('../gm-map-preparation.js');
function main(args){
 if(args[0]!=='validate'||!args[1]||!args[2])throw Error('Usage: node scripts/gm-map.cjs validate PATCH.json FRESH_SNAPSHOT.json');
 const patch=JSON.parse(fs.readFileSync(args[1],'utf8')),snapshot=JSON.parse(fs.readFileSync(args[2],'utf8'));
 if(snapshot.format!=='zargota-gm-map-snapshot'||snapshot.version!==1||snapshot.mapKey!==patch.mapKey)throw Error('wrong snapshot');
 const plan=model.build(snapshot.state,patch,snapshot.items);
 console.log(JSON.stringify({ok:true,offline:true,report:plan.report,assetsToVerifyInBrowser:plan.assets},null,2));
}
if(require.main===module)try{main(process.argv.slice(2));}catch(e){console.error(e.message);process.exitCode=1;}
module.exports={main};
