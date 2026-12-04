'use strict';

const {applyCourtyardLayout} = require('./linin-estate-courtyard.cjs');

const coachId = 'scene-linin-coach-interior';
const yardId = 'scene-linin-estate-courtyard';
const arrivalId = 'linin-coach-home-arrival';
const arrived = 'linin-estate-arrived';
const leftCoach = 'linin-left-coach-at-home';
const soloTrack = 'assets/stories/audio/lin-in/courtyard-freeroam.mp3';
const doorSound = 'assets/stories/audio/lin-in/stagecoach-door.wav';
const thought = {
  speaker:'lin-in', speakerName:'Лин’Ин · про себя', speakerNameUk:'Лін’Ін · подумки',
  firstShowPortrait:true, showPortrait:true, emotion:'thinking'
};

const inspections = [
  {
    id:'linin-estate-look-coach', title:'Дилижанс', titleUk:'Диліжанс', x:80, y:220,
    text:'Надо было попросить Боблина что-нибудь сыграть. Раз уж книжка про музыку.',
    textUk:'Треба було попросити Бобліна щось заграти. Якщо вже книжка про музику.'
  },
  {
    id:'linin-estate-look-window', title:'Свет в окне', titleUk:'Світло у вікні', x:340, y:220,
    text:'Наверху горит свет. Отсюда не разглядеть, кто там.',
    textUk:'Нагорі світиться. Звідси не розгледіти, хто там.'
  },
  {
    id:'linin-estate-look-garden', title:'Калитка в сад', titleUk:'Хвіртка до саду', x:600, y:220,
    text:'Пахнет, как у мамы над ступкой. Даже здесь, за калиткой.',
    textUk:'Пахне, як у мами над ступкою. Навіть тут, за хвірткою.'
  },
  {
    id:'linin-estate-look-porch', title:'Крыльцо', titleUk:'Ґанок', x:860, y:220,
    text:'К чужим проще. Там хотя бы полагается постучать.',
    textUk:'До чужих простіше. Там хоча б годиться постукати.'
  }
];

function revise(episode) {
  const solo = episode.nodes.find(node => node.id === 'linin-coach-alone');
  const onward = solo?.links?.find(link => link.id === 'linin-ride-alone');
  const arrival = episode.nodes.find(node => node.id === arrivalId);
  const coach = episode.scenes.find(record => record.id === coachId)?.scene;
  const yard = episode.scenes.find(record => record.id === yardId)?.scene;
  const university = episode.scenes.find(record => record.id === 'scene-linin-university-courtyard');
  const hero = university?.scene.tokens.find(token => token.id === episode.heroTokenId);
  if (!coach || !yard || !hero || arrival?.editorSceneId !== coachId || solo?.editorSceneId !== coachId ||
      onward?.effect !== 'linin-riding-home-alone' || onward.resumeWagon !== true ||
      solo.musicEvent?.sound !== soloTrack) throw Error('Missing the authored solitary coach departure or estate courtyard');
  if (onward.sceneId || (onward.to && onward.to !== arrivalId)) throw Error('Solitary departure already leads elsewhere');
  if (arrival.links?.some(link => link.id !== 'linin-leave-coach-at-home')) throw Error('Estate arrival already has another exit');
  if (arrival.text !== 'У ворот, пожалуйста. Здесь я сойду.' && arrival.text !== 'Уже приехали?')
    throw Error('Estate arrival has a newer authored line');
  const rideStages = {fieldsMs:50000,transitionMs:40000,forestMs:20000,gateMs:2000};
  const sequence = [
    {type:'coachForestRide',rideStages,durationMs:Object.values(rideStages).reduce((total,ms)=>total+ms,0),
      actionId:'linin-estate-forest-approach'},
    {type:'coachStop',actionId:'linin-estate-wheels-settle'}
  ];
  const exitActions = [
    {type:'sound',sound:doorSound,waitForEndMs:3500,actionId:'linin-estate-open-coach-door'}
  ];
  for (const [field, actions] of [['beforeWorldActions',sequence],['afterWorldActions',exitActions]]) {
    if (arrival[field]?.some(action => !actions.some(own => own.actionId === action.actionId) &&
      !(field==='afterWorldActions' && action.actionId==='linin-estate-leave-coach')))
      throw Error('Estate arrival has other authored actions in '+field);
  }
  for (const draft of inspections) {
    const existing = episode.nodes.find(node => node.id === draft.id);
    if (existing && (existing.editorSceneId !== yardId || existing.speaker !== thought.speaker))
      throw Error('Courtyard inspection ID already used: '+draft.id);
  }
  const homeMarkers = [episode.storyItems,episode.player.inventoryItems].map(items =>
    items.find(item => item.itemId === 'linin-dorogograd-map')?.travelMap?.destinations
      ?.find(place => place.id === 'linin-route-home'));
  if (!homeMarkers.every(place => place?.landmark && ['scene-linin-estate-approach',yardId].includes(place.sceneId)))
    throw Error('Expected the read-only home landmark on both copies of the map');

  onward.to = arrivalId;
  // The same performance carries through the fade. Direct yard tests start it through entryMusic.
  solo.musicEvent.scope = 'episode';
  solo.musicEvent.continueIfPlaying = true;
  Object.assign(arrival, thought, {
    text:'Уже приехали?', textUk:'Уже приїхали?',
    slides:[{speaker:'lin-in',speakerName:'Лин’Ин',speakerNameUk:'Лін’Ін',showPortrait:true,emotion:'speaking',
      text:'Спасибо. Здесь я сойду.',textUk:'Дякую. Тут я вийду.'}],
    beforeWorldActions:sequence, afterWorldActions:exitActions, effect:arrived,
    links:[{id:'linin-leave-coach-at-home',label:'Выйти из дилижанса',labelUk:'Вийти з диліжанса',
      sceneId:yardId,showLabel:true,directPassage:true,effect:leftCoach}]
  });
  delete arrival.stopWagon;
  delete arrival.portrait;

  // Older runs have already chosen "ride on" and are still in the empty coach.
  // The delayed zone only fires in free-roam. The new route enters directly from its dialogue.
  const coaches = new Set([coach]);
  if (episode.activeSceneId === coachId && episode.scene) coaches.add(episode.scene);
  for (const scene of coaches) {
    const zones = scene.story.zones ||= [];
    for (const [id,requires,unless] of [
      ['linin-estate-recover-onward',onward.effect,arrived],
      ['linin-estate-recover-exit',arrived,leftCoach]
    ]) {
      const recovery = {id,requires,unless,mode:'enter',once:true,restoreIfMissing:true,x:50,y:50,
        points:[[0,0],[100,0],[100,100],[0,100]],delaySeconds:.6,entryId:arrivalId};
      const prior = zones.find(zone => zone.id === id);
      if (prior) Object.assign(prior,recovery);
      else zones.push(recovery);
    }
  }
  for (const marker of homeMarkers) marker.sceneId = yardId;
  const layouts = new Set([yard]);
  if (episode.activeSceneId === yardId && episode.scene) layouts.add(episode.scene);
  for (const scene of layouts) {
    applyCourtyardLayout(scene, hero);
    scene.story.entryMusic = {...solo.musicEvent};
  }
  for (const draft of inspections) {
    const existing=episode.nodes.find(node=>node.id===draft.id);
    if(existing)existing.replayMode='once';
    else episode.nodes.push({...draft,...thought,editorSceneId:yardId,kind:'dialogue',replayMode:'once',links:[]});
  }
  return episode;
}

module.exports = {revise};
