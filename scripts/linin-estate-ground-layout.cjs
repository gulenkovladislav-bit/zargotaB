'use strict';

// Coordinates follow 03-ground-work.png, looking down with the front door at the bottom.
// The board uses the painting's aspect ratio so a point stays on the same floorboard at any zoom.
const art = 'assets/stories/backgrounds/lin-in/estate/ground-floor.webp';
const spawn = {x:51.3, y:90};
const floor = [[5.2,4.8],[94.5,4.8],[94.5,93.2],[54.6,93.2],
  [54.6,97.5],[48.4,97.5],[48.4,93.2],[5.2,93.2]];

function rectangle(x1,y1,x2,y2) {
  return [[x1,y1],[x2,y1],[x2,y2],[x1,y2]];
}

// Wall sections end at the actual jambs. Each removable object or distinct wall
// has its own stable ID so an editor can later change one room in isolation.
const rectangles = [
  ['kitchen-hall-wall',40.7,4.6,42.2,37.9], ['kitchen-hall-jamb',40.7,44.9,42.2,47.5],
  ['parlor-hall-wall',43.5,49.3,45.6,76.7], ['parlor-hall-jamb',43.5,84.7,45.6,93.4],
  ['herbs-hall-wall',59,4.6,60.9,27.6], ['wash-hall-jamb',59,34.7,60.8,40.8],
  ['study-hall-wall',59,47.6,60.8,78.4], ['study-hall-jamb',59,86.3,60.8,93.3],
  ['kitchen-parlor-wall',4.8,47.5,44.8,49.9], ['herbs-wash-wall',60.6,37.2,94.9,40.2],
  ['wash-study-wall',60.6,50.7,95.1,53.9], ['closed-pantry',77.9,39.9,94.8,51],
  ['cross-hall-jamb-west',44.8,49.2,47.4,51.6], ['cross-hall-jamb-east',54.3,49.2,59.1,51.6],
  ['stair-newel',48.6,14.4,52.4,36.3],
  ['kitchen-range',5.5,11.9,11.3,47.2], ['kitchen-dresser',5.3,4.6,33.3,12],
  ['kitchen-shelves',36.9,5,40.7,36.5], ['bread-trough',16,43.3,28.1,47.4],
  ['kitchen-crock',35.9,43.2,39.5,47.3], ['kitchen-hamper',29.6,11.7,33.3,17.4],
  ['herbs-shelves',61,4.6,67.4,27.4], ['herbs-bench',67.4,5.1,94.1,13.3],
  ['herbs-drawers',89,12.9,94.3,36.7], ['herbs-basket',85,27.8,89,35.7],
  ['herbs-low-bench',67.2,33.5,80,37.2], ['herbs-wash-jug',62.2,32.7,66,37.3],
  ['wash-table',65.2,40.2,72.6,48.6], ['wash-pail',73,43.3,76.4,47.8],
  ['hall-settle',45.6,54.3,48.3,76.7], ['cloak-rack',54.7,55.1,59.1,76.5],
  ['parlor-table',13.1,58.5,36.3,70.2], ['parlor-chair-west',17,56.4,20.8,73.9],
  ['parlor-chair-middle',23.5,56.1,27.2,74.1], ['parlor-chair-east',29.1,56.2,32.6,73.9],
  ['parlor-armchair-west',10.1,75,17.8,86.9], ['parlor-tea-table',17.5,78,24.1,86.4],
  ['parlor-armchair-east',23.6,75.5,30.6,86.7],
  ['parlor-china',8.4,49.9,28.2,55.5], ['parlor-fire',5.1,58.1,8.8,77],
  ['parlor-north-chest',36.7,49.8,43.3,57.4], ['parlor-sideboard',40.7,59.4,43.5,70.9],
  ['parlor-front-chest',15.6,88,28.9,93.5], ['parlor-front-shelves',36.7,87.6,43.4,93.4],
  ['study-map-table',70.3,63.6,84.1,86.6], ['study-desk-chair',75.2,59.2,79.6,64],
  ['study-north-chest',61,54,67.3,58.5], ['study-west-bookcase',61,59,63.7,78.6],
  ['study-scrolls',86.4,54.1,94.5,78.2], ['study-globe',88.3,79.4,93.3,87.7],
  ['study-left-chest',62.8,89.2,72.2,93.3], ['study-right-chest',84.1,89.2,93.3,93.3],
];
const outlines = [
  ['bread-island',[[16.4,14.6],[27.7,15.4],[28.4,22.4],[27,34],[26.4,40.6],[17.4,40.7],[16.4,35.1]]],
  ['drying-frame',[[68.4,16.4],[74.2,13.8],[75.3,22.8],[70.6,26.1],[68.1,24]]],
  // Back of the two-flight staircase is upstairs. Leave the foot and the first steps accessible.
  ['upper-staircase',[[42.2,4.7],[59,4.7],[59,26.7],[52.3,26.7],[51.7,16.1],[48.6,16.1],[48.6,30.6],[42.2,30.6]]],
];

// The player joins an approach at its last visible waypoint. The perimeter
// sweeps cover positions behind furniture; the short hall route following them
// is visible from each doorway and from the usual inspection positions.
const hallNorth = [54.4,31.3], hallCross = [51,42], hallMiddle = [51.3,51], hallSouth = [51.3,81.7];
const roomSweep = [
  // Parlor, cabinet and the continuous passage between the two lower doors.
  [12,90],[9.4,88.5],[9.4,87.7],[23.5,87.7],[30.8,87.7],[23.5,87.7],[9.4,87.7],[9.4,86],
  [9.3,77.7],[10,66],[9.8,56.7],[7.3,56.8],[7.1,52.8],
  [7.3,56.8],[12.4,55.8],[22,55.8],[28.1,55.8],[36.6,55.8],[36.55,58.7],[37.6,58.7],
  [38.3,74.6],[28.1,74.6],[21.8,74.6],[13.6,74.6],[21.8,74.6],[28.1,74.6],
  [38.3,74.6],[37.7,81.5],[46.3,81.7],hallSouth,[60.4,82.4],[66.5,82.4],
  [67.6,88],[83,88.2],[86.4,88.2],[93.9,88.4],[93.9,79],[85.7,78.8],[85.4,56.1],[70.5,55.7],
  [66.6,62],[65.3,58.75],[61.6,58.75],[65.3,58.75],[66.6,62],[66,76],
  [66.5,82.4],hallSouth,hallMiddle,hallCross,
  // Kitchen, both aisles around the bread island.
  [41.4,41.1],[31.7,41.9],[13,41.9],[13.4,13.6],[28.2,13.3],[29.3,20],[34.6,19.3],
  [34.8,8.4],[34.6,19.3],
  [31.6,36],[31.7,41.9],[40,42.4],[40,46],[40,42.4],[41.4,41.1],hallCross,
  // Wash stand and herb room aisles.
  [62.5,44],[63.8,49.6],[73.4,49.6],[77.2,49.4],[77.2,41.7],[73.8,41.6],
  [77.2,41.7],[77.2,49.4],[63.8,49.6],[62.5,44],hallCross,hallNorth,[61.6,31],
  [61.6,35.8],[61.6,31],[64.2,31],
  [67.9,29.5],[77.4,28.2],[81.9,19.4],[87.1,15.3],[76.1,14.1],[73.1,13.5],[76.1,14.1],[81.9,19.4],
  [83.3,31.8],[81.8,35.4],[81.7,31.4],[77.4,28.2],[67.9,29.5],[64.2,31],hallNorth
];
const hallToHerbs = [hallSouth,hallMiddle,hallCross,hallNorth,[63.9,30.9],[70,29],[74.1,27.7]];
const hallToChart = [hallNorth,hallCross,hallMiddle,hallSouth,[63,81.7],[67.2,80]];
const hallToCloak = [hallNorth,hallCross,hallMiddle,[51.3,81.2],[51.4,63.2]];
const hallToExit = [hallNorth,hallCross,hallMiddle,hallSouth,[51.3,89.8]];
const exitPath = [...roomSweep,...hallToExit];

function makeNotes() {
  const notes = [
    ['cloak','Вешалка в прихожей','Вішак у передпокої',56.1,63,hallToCloak],
    ['herbs','Сушилка для трав','Сушарка для трав',72.4,22.2,hallToHerbs],
    ['chart','Карта на столе','Мапа на столі',73.4,78.1,hallToChart],
  ];
  return notes.map(([key,name,nameUk,x,y,route])=>({
    id:'linin-ground-spot-'+key, entryId:'linin-ground-look-'+key, name, nameUk, x, y,
    type:'note', size:42, markerSize:20, visible:true,approachShortcut:true,
    approachPath:structuredClone([...roomSweep,...route])
  }));
}

function upsert(items, additions) {
  for(const item of additions) {
    const i = items.findIndex(old=>old.id===item.id);
    if(i===-1) items.push(item);
    else Object.assign(items[i],item);
  }
}

function applyGroundLayout(scene,hero) {
  if(!hero?.id||!hero.image) throw Error('Ground floor requires the episode hero token');
  Object.assign(scene,{boardWidth:1397/64,boardHeight:1126/64,gridSize:64});
  upsert(scene.layers ||= [],[{id:'linin-ground-background',image:art,fit:'contain',visible:true,opacity:1}]);
  upsert(scene.tokens ||= [],[{...structuredClone(hero),...spawn,size:52,visible:true,hidden:false},...makeNotes()]);
  const story = scene.story ||= {};
  Object.assign(story,{cameraFit:'contain',cameraZoom:1,wheelZoom:{max:1.65},movementSpeed:.48,
    spawnX:spawn.x,spawnY:spawn.y,walkable:structuredClone(floor)});
  const blockers = [...rectangles.map(([id,...bounds])=>[id,rectangle(...bounds)]),...outlines]
    .map(([id,points])=>({id:'linin-ground-block-'+id,points:structuredClone(points),blocked:true}));
  const surfaces = [
    ['floor','wood',floor,.17], ['stairs','wood',rectangle(42.3,30.7,48.5,38.1),.24],
    ['threshold','stone',rectangle(48.4,94.1,54.6,97.5),.19],
  ].map(([id,surface,points,surfaceVolume])=>({id:'linin-ground-surface-'+id,surface,
    points:structuredClone(points),surfaceSoundEnabled:true,surfaceEffects:false,surfaceVolume}));
  const hearth = {id:'linin-ground-hearth-sound',name:'Огонь в камине',nameUk:'Вогонь у каміні',
    x:6.1,y:68,spatial:true,loop:true,resume:true,markerVisible:false,radiusCells:3.6,
    attenuation:1.4,volume:.18,sound:'assets/stories/audio/fireplace.mp3'};
  upsert(story.zones ||= [],[...blockers,...surfaces,hearth]);
  upsert(story.decorations ||= [],[
    {id:'linin-ground-hearth-light',kind:'lamp',x:6.1,y:68,size:47,duration:4.1,
      lightEnabled:true,showTexture:false,lightOpacity:.19},
    {id:'linin-ground-range-light',kind:'lamp',x:8.3,y:30.5,size:28,duration:3.7,
      lightEnabled:true,showTexture:false,lightOpacity:.12}
  ]);
  return scene;
}

module.exports = {applyGroundLayout,exitPath};
