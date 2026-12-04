'use strict';

const yard = 'scene-linin-university-courtyard';
const coach = 'scene-linin-coach-interior';
const meeting = 'linin-courtyard-at-the-hedge';
const discovery = 'linin-courtyard-bush-discovery';
const boblin = 'linin-courtyard-boblin';
const mapId = 'linin-dorogograd-map';
const universityNames = {name:'Университет ЗТУЗ', nameUk:'Університет ЗТУЗ'};

function labelUniversity(episode) {
  for (const items of [episode.storyItems, episode.player.inventoryItems]) {
    const university = items.find(item => item.itemId === mapId)?.travelMap?.destinations
      ?.find(place => place.id === 'linin-route-university');
    if (!university) throw new Error('Missing university landmark in the Dorogograd itinerary');
    Object.assign(university, universityNames);
  }
  return episode;
}
const promised = 'linin-boblin-lift-promised';
const boarded = 'linin-coach-boarded';
const shrub = 'linin-boblin-rustling-hedge';
const routeQuest = 'linin-quest-coach-route';

function upsert(items, value) {
  const current = items.find(item => item.id === value.id);
  if (current) Object.assign(current, value);
  else items.push(value);
}

function placeHedge(scene) {
  const actor = scene.tokens.find(token => token.id === boblin);
  if (!actor) throw new Error('Courtyard Boblin token missing');
  Object.assign(actor, {x:19.2, y:50.2, visible:false, unlessFlag:boarded, approachPath:[[45,53],[43,63],[33,64],[25.8,61.8],[21.9,59.4]]});
  upsert(scene.story.zones, {
    id:'linin-boblin-hedge-approach', x:20.8, y:57.2, radiusCells:.83,
    boardWidth:24, boardHeight:13.5, mode:'enter', once:true, markerVisible:false,
    unless:'linin-boblin-found', effect:'linin-boblin-found', entryId:discovery
  });
  upsert(scene.story.decorations, {
    id:shrub, kind:'rustlingShrub', image:scene.layers.find(layer => layer.id === 'linin-court-background').image,
    x:16.65, y:43.25, widthPercent:4.85, heightPercent:8.85,
    silhouette:'polygon(1% 38%,7% 18%,19% 6%,33% 3%,44% 14%,47% 33%,63% 29%,75% 37%,80% 50%,92% 49%,98% 71%,87% 84%,74% 94%,35% 95%,24% 78%,9% 66%)'
  });
}

function apply(episode) {
  const e = structuredClone(episode);
  placeHedge(e.scenes.find(record => record.id === yard).scene);
  if (e.activeSceneId === yard && e.scene) placeHedge(e.scene);
  upsert(e.nodes, {
    id:discovery, editorSceneId:yard, kind:'dialogue', title:'У изгороди', titleUk:'Біля живоплоту',
    x:350, y:510, speaker:'lin-in', speakerName:'Лин’Ин · про себя', speakerNameUk:'Лін’Ін · подумки',
    firstShowPortrait:true, showPortrait:true, emotion:'smirk', text:'Ну и ну.', textUk:'Оце так.',
    links:[{id:'linin-hedge-emerge',to:meeting}],
    afterWorldActions:[
      {type:'move', sceneId:yard, kind:'tokens', id:boblin, arrival:'throughFoliage', points:[[19.9,53.3],[21.7,59.1]], durationMs:850},
      {type:'disable', sceneId:yard, kind:'decorations', id:shrub}
    ]
  });
  const node = e.nodes.find(node => node.id === meeting);
  const agreement = node.links.find(link => link.id === 'linin-board-coach');
  if (!agreement) throw new Error('Courtyard boarding link missing');
  delete agreement.sceneId;
  delete agreement.to;
  Object.assign(agreement,{label:'Развернуть карту',labelUk:'Розгорнути мапу',effect:promised,openTravelMap:mapId});
  const reminder = 'linin-boblin-route-reminder';
  node.repeatRoutes = [...(node.repeatRoutes || []).filter(route => route.requires !== promised),{requires:promised,to:reminder}];
  upsert(e.nodes,{
    id:reminder,editorSceneId:yard,kind:'dialogue',title:'Поворот за воротами',titleUk:'Поворот за брамою',
    x:node.x+80,y:node.y+120,speaker:'lin-in-goblin-friend',speakerName:'Боблин',speakerNameUk:'Боблін',
    firstShowPortrait:true,showPortrait:true,text:'Дай сюда карту, покажу пальцем.',textUk:'Дай сюди мапу, покажу пальцем.',
    links:[],openTravelMap:mapId
  });
  const quest = e.quests.find(quest => quest.id === 'linin-quest-meet');
  const nextId = quest.nextId === routeQuest ? e.quests.find(q => q.id === routeQuest)?.nextId : quest.nextId;
  quest.nextId = routeQuest;
  upsert(e.quests,{
    id:routeQuest, title:'За городские ворота', titleUk:'За міську браму',
    objective:'Выбрать на карте остановку Боблина.', objectiveUk:'Вибрати на мапі зупинку Бобліна.',
    dialogueId:'linin-coach-boblin-ride', recoveryFlag:boarded, ...(nextId ? {nextId} : {})
  });
  for (const items of [e.storyItems, e.player.inventoryItems]) {
    const map = items.find(item => item.itemId === mapId);
    if (!map) throw new Error('Dorogograd item missing');
    map.travelMap = {
      mode:'itinerary', title:map.name, titleUk:map.nameUk, image:map.inspectImage, sound:map.inspectSound, volume:map.inspectVolume,
      requires:promised, departureSceneId:yard, boardedFlag:boarded,
      instruction:'Выберите, где высадить Боблина.', instructionUk:'Виберіть, де висадити Бобліна.',
      destinations:[
        {id:'linin-route-university',sceneId:yard,x:51.5,y:57,width:9,height:11,...universityNames,marker:'origin',landmark:true},
        {id:'linin-route-turnoff',sceneId:coach,entryId:'linin-coach-boblin-ride',x:64.3,y:81.45,width:5,height:6.2,name:'Поворот за воротами',nameUk:'Поворот за брамою',marker:'stop',description:'Здесь сойдёт Боблин.',descriptionUk:'Тут вийде Боблін.'},
        {id:'linin-route-home',sceneId:'scene-linin-estate-approach',x:82.7,y:76.9,width:4.8,height:6.8,name:'Дом Лин’Ин',nameUk:'Дім Лін’Ін',marker:'home',landmark:true}
      ]
    };
  }
  return e;
}
module.exports = {apply, labelUniversity};
