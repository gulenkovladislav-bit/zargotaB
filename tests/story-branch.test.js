const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');const context={window:{}};vm.runInNewContext(fs.readFileSync('story-branch.js','utf8'),context);const api=context.window.ZargotaStoryBranch;
const d={nodes:[{id:'a',image:'one.png',imageMotion:{loop:true},typingSound:'click',damage:5,links:[{to:'b'}]},{id:'b',image:'own.png',links:[{to:'c'},{to:'a'}]},{id:'c',links:[]}]};api.share(d,'a');assert.equal(api.resolve(d,d.nodes[1]).image,'one.png');assert.equal(api.resolve(d,d.nodes[2]).typingSound,'click');assert.equal(api.resolve(d,d.nodes[2]).damage,undefined);assert.equal(d.nodes[1].image,'own.png');d.nodes[1].branchOverride=true;assert.equal(api.resolve(d,d.nodes[1]).image,'own.png');d.nodes[1].branchOverride=false;d.nodes[0].image='updated.png';assert.equal(api.resolve(d,d.nodes[2]).image,'updated.png');
d.nodes.push({id:'new',links:[]});d.nodes[2].links.push({to:'new'});assert.equal(api.resolve(d,d.nodes[3]).image,'updated.png');d.nodes.push({id:'other',branchShared:true,image:'other.png',links:[{to:'new'}]});assert.equal(api.source(d,d.nodes[3]),null);d.nodes[3].branchSourceId='a';assert.equal(api.resolve(d,d.nodes[3]).image,'updated.png');assert.equal(api.resolve(JSON.parse(JSON.stringify(d)),d.nodes[3]).image,'updated.png');console.log('PASS: branch inheritance, new descendants, live updates, explicit source, ambiguity, cycles, overrides, no destructive copies or inherited damage.');
// A shared river backdrop is one bundle: changing nodes must not restart its frame loop.
const river={frames:[{image:'river-1.png'},{image:'river-2.png'}],loop:true};
d.nodes[0].imageSequence=river;d.nodes[0].imageRevealFrom='river-before.png';
assert.equal(api.resolve(d,d.nodes[1]).imageSequence,river);
assert.equal(api.resolve(d,d.nodes[2]).imageRevealFrom,'river-before.png');
d.nodes[1].branchOverride=true;assert.equal(api.resolve(d,d.nodes[1]).imageSequence,undefined);
d.nodes[1].branchOverride=false;d.nodes[1].imageSequence={frames:[{image:'stale.png'}]};
delete d.nodes[0].imageSequence;assert.equal(api.resolve(d,d.nodes[1]).imageSequence,undefined,'a static shared source clears stale child animation');
console.log('PASS: shared frame sequence and reveal source, own-background override, no stale child sequence.');
