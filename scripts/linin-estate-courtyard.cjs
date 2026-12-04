'use strict';
const fs = require('node:fs');
const path = require('node:path');

// Geometry is traced in the 1100 × 619 reference view of the approved 16:9 painting.
// Convert once so collision, occlusion, hotspots and effects share the same landmarks.
const background = 'assets/stories/backgrounds/lin-in/estate/courtyard.webp';
const spawn = {x:22.7, y:76.5};
const prefix = 'linin-estate-';
function percent(value, span) { return Number((100 * value / span).toFixed(3)); }
function points(vertices) { return vertices.map(([x,y]) => [percent(x,1100),percent(y,619)]); }
function position(x,y) { return {x:percent(x,1100), y:percent(y,619)}; }

// Walkable ground follows the service lane at left, the steps, the *outside*
// of the walled herb garden, and both sides of the open entrance gate.
const court = [[12,302],[106,304],[181,294],[206,275],[215,257],[234,253],
  [240,280],[241,305],[257,328],[309,340],[379,340],[453,342],[491,342],
  [497,325],[514,323],[517,313],[564,313],[570,325],[588,326],[594,344],
  [656,341],[754,343],[812,355],[828,380],[862,412],[909,433],[965,449],
  [1045,466],[1068,472],[1094,482],[1084,528],[967,543],[740,544],[648,552],
  [639,604],[638,618],[439,618],[438,602],[423,562],[340,541],[230,537],
  [86,540],[19,522],[9,481],[24,444],[24,398],[12,358]];
const flowerBed = [[407,441],[411,426],[425,411],[448,398],[483,388],[517,383],
  [554,382],[590,386],[625,397],[649,409],[665,424],[669,440],[666,456],[649,474],
  [625,486],[590,495],[550,500],[508,499],[472,491],[443,481],[421,468],[410,454]];
const horses = [[200,389],[209,372],[219,354],[225,351],[229,362],[232,357],
  [236,357],[236,374],[230,388],[237,383],[248,366],[255,359],[259,365],
  [263,361],[265,367],[264,380],[259,394],[254,412],[253,439],[248,448],
  [245,439],[246,418],[240,440],[234,451],[230,446],[230,422],[218,425],[205,413]];
const carriage = [[145,452],[151,437],[157,413],[172,401],[194,398],[218,400],
  [236,410],[241,429],[236,449],[239,470],[233,497],[229,512],[222,523],
  [214,519],[214,504],[170,501],[161,516],[153,519],[147,514],[145,493]];
const stoneWallL = [[0,532],[142,531],[261,529],[371,531],[384,537],[386,618],[0,618]];
const stoneWallR = [[675,538],[772,533],[880,532],[1016,533],[1100,530],[1100,619],[675,619]];
const pierL = [[370,497],[377,492],[389,490],[389,483],[387,479],[391,474],[397,475],
 [400,480],[397,486],[398,492],[412,497],[411,606],[371,605]];
const pierR = [[662,496],[675,491],[675,483],[673,481],[676,475],[682,474],[688,479],
 [686,486],[685,491],[700,495],[704,605],[660,605]];
const garden = [[813,356],[819,321],[840,291],[834,223],[853,207],[1074,209],
 [1097,229],[1100,423],[1067,466],[998,468],[961,464],[958,453],[913,451],
 [887,445],[857,433],[836,419],[824,401],[815,381]];
const westRoot = [[0,210],[27,202],[48,224],[42,265],[34,309],[40,343],
 [55,375],[74,392],[94,404],[86,416],[60,417],[52,429],[28,440],[0,444]];
const northBedL = [[241,307],[273,307],[291,317],[326,316],[336,324],[388,323],
 [395,314],[431,322],[479,312],[492,318],[489,354],[445,358],[386,363],
 [349,362],[311,361],[276,357],[252,346],[239,332]];
const northBedR = [[591,316],[612,311],[640,320],[681,310],[709,317],[730,308],
 [755,319],[784,306],[814,300],[822,323],[816,372],[798,375],[769,369],
 [726,365],[680,361],[631,358],[593,353]];
const wingDoors = [[104,230],[178,228],[178,281],[185,287],[175,298],[108,304]];
const footprints = [
 ['flowerbed',flowerBed],['coach-body',carriage],['horses',horses],['garden-enclosure',garden],
 ['west-tree',westRoot],['facade-planting-west',northBedL],['facade-planting-east',northBedR],
 ['coach-house',wingDoors],['boundary-west',stoneWallL],['boundary-east',stoneWallR],
 ['gatepost-west',[[370,569],[413,569],[412,606],[370,606]]],
 ['gatepost-east',[[661,569],[702,569],[704,605],[660,605]]],
 ['gate-leaf-west',[[408,593],[437,570],[441,571],[439,577],[414,599],[409,600]]],
 ['gate-leaf-east',[[637,571],[642,570],[667,592],[667,600],[638,578]]]
];
const overhangs = [
 ['coach-body',carriage],['horses',horses],['west-tree',westRoot],
 ['wall-west',stoneWallL],['wall-east',stoneWallR],['pier-west',pierL],['pier-east',pierR],
 ['garden-wall',[[813,351],[822,361],[836,383],[861,394],[888,400],[911,401],
  [918,381],[934,385],[934,394],[949,397],[950,387],[959,392],[960,407],
  [1001,413],[1036,409],[1068,395],[1063,461],[999,465],[915,451],
  [859,433],[832,410],[819,386]]],
 ['flowerbed-rim',[[407,436],[412,446],[426,460],[446,471],[477,480],[514,486],
  [549,487],[590,483],[623,475],[650,463],[664,450],[668,439],[666,457],[650,474],
  [623,488],[589,496],[549,500],[509,499],[469,490],[440,480],[417,463]]]
];
// Clockwise travel lane; the player can always approach from either arc of the bed.
// The approach routine picks the last visible waypoint, including on subsequent visits.
const ring = [[285,432],[333,402],[397,375],[476,371],[560,370],[646,374],[711,395],
 [753,426],[759,462],[725,482],[687,478],[652,486],[620,509],[568,526],[472,518],
 [434,492],[406,480],[376,473],[320,470]];
function approachRing(index, tail) {
  const serviceLane = [[222,265],[220,294],[192,321],[123,346],[107,392],[103,460],
    [115,507],[148,523],[184,525],[223,528],[255,512],[273,477]];
  return points([...serviceLane,...ring,...ring.slice(0,index+1),...tail]);
}

function landmarks() {
  const entries = [
   ['coach','Дилижанс','Диліжанс',210,468,62,1,0,[[262,456],[249,470]]],
   ['garden','Садовая калитка','Садова хвіртка',936,429,54,1,8,[[808,477],[868,474],[930,475]]],
   ['porch','Крыльцо','Ґанок',517,348,38,1,4,[[540,359],[517,348]]],
   ['window','Освещённое окно','Освітлене вікно',748,222,48,3,5,[[688,380],[741,369]]]
  ];
  return entries.map(([key,name,nameUk,x,y,size,radius,around,tail]) => ({
    id:prefix+'spot-'+key, type:'note', name, nameUk, ...position(x,y), size, markerSize:21,
    visible:true, entryId:prefix+'look-'+key, interactionRadiusScale:radius,
    approachPath:approachRing(around,tail)
  }));
}
function zones() {
  const blockers=footprints.map(([key,p])=>({id:prefix+'block-'+key,blocked:true,points:points(p)}));
  const covers=overhangs.map(([key,p])=>({id:prefix+'cover-'+key,occlusion:true,occlusionFeather:1.3,points:points(p)}));
  // The open iron leaves are nearly edge-on. Cover just the painted ironwork,
  // so someone crossing behind the gates remains visible between the bars.
  covers.push({id:prefix+'cover-wrought-iron',occlusion:true,occlusionBitmap:{
    format:'png',width:1024,height:576,
    data:fs.readFileSync(path.resolve(__dirname,'..',path.dirname(background),'gate-iron-mask.png')).toString('base64')
  }});
  const surfaces=[
    ['gravel-drive','gravel',court,.18],
    ['coach-house-apron','stone',[[149,309],[203,286],[238,285],[241,304],[191,327],[152,328]],.19],
    ['front-steps','stone',[[498,327],[582,327],[593,357],[488,357]],.22],
    ['west-wheel-rut','mud',[[330,414],[344,402],[360,398],[350,407],[340,423],[335,443],[331,454],[326,448]],.15],
    ['east-wheel-rut','mud',[[744,423],[754,429],[764,448],[757,472],[744,480],[751,459],[752,446]],.15]
  ].map(([key,surface,p,volume])=>({id:prefix+'surface-'+key,surface,points:points(p),surfaceSoundEnabled:true,surfaceEffects:false,surfaceVolume:volume}));
  return [...blockers,...covers,...surfaces];
}
function effects() {
  function patch(id, kind, x,y,details) { return {id:prefix+'fx-'+id,kind,...position(x,y),...details}; }
  function light(id,x,y,size,strength,period) {
    return patch(id,'lamp',x,y,{size,lightEnabled:true,showTexture:false,lightOpacity:strength,duration:period});
  }
  return [
    patch('west-crown','fallingLeaves',81,248,{size:170,height:278,count:4,particleSize:5,speed:.72,opacity:.63,rotation:-9}),
    patch('pear-crown','fallingLeaves',1001,235,{size:123,height:190,count:3,particleSize:4.8,speed:.62,opacity:.64,rotation:7}),
    patch('west-drive','groundLeaves',117,403,{size:141,height:47,count:2,particleSize:5.2,speed:.83,opacity:.53,rotation:3}),
    patch('east-drive','groundLeaves',831,498,{size:193,height:41,count:2,particleSize:4.7,speed:.71,opacity:.55,rotation:-12}),
    patch('chimney','hearthSmoke',310,9,{size:32,height:53,count:4,particleSize:23,speed:.7,opacity:.19}),
    patch('coach-house-drips','roofDrips',197,263,{size:20,height:98,count:1,particleSize:2.6,speed:.61,opacity:.26}),
    patch('garden-well','ripples',984,257,{size:31,height:20,count:1,rippleSize:13,flatness:.25,duration:13,opacity:.18}),
    light('coach-house-lamp',190,243,23,.23,4.1),
    light('porch-lamp-west',487,286,30,.26,3.2),light('porch-lamp-east',594,286,29,.24,3.9),
    light('garden-lamp',967,380,30,.24,4.4),
    light('coach-lamp-west',150,449,17,.15,3.4),light('coach-lamp-east',215,451,17,.15,4.6),
    light('window',748,204,39,.11,6.1)
  ];
}
function upsertAll(items, additions) {
  for(const item of additions){
    const i=items.findIndex(old=>old.id===item.id);
    if(i<0)items.push(item);else items[i]={...items[i],...item};
  }
}

function applyCourtyardLayout(scene, hero) {
  if(!hero?.id || !hero.image)throw Error('Estate courtyard needs the episode hero token');
  Object.assign(scene,{boardWidth:24,boardHeight:13.5,gridSize:64});
  scene.layers ||= [];
  upsertAll(scene.layers,[{id:prefix+'courtyard-background',image:background,visible:true,fit:'contain',opacity:1}]);
  scene.tokens ||= [];
  upsertAll(scene.tokens,[{...structuredClone(hero),...spawn,visible:true,hidden:false,size:52},...landmarks()]);
  const story=scene.story ||= {};
  Object.assign(story,{cameraFit:'cover',cameraZoom:1.32,cameraCenterY:49,wheelZoom:{max:1.9},movementSpeed:.42,
    spawnX:spawn.x,spawnY:spawn.y,walkable:points(court)});
  upsertAll(story.zones ||= [],zones());
  upsertAll(story.decorations ||= [],effects());
  return scene;
}
module.exports = {applyCourtyardLayout};
