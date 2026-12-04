'use strict';

const {applyGroundLayout, exitPath} = require('./linin-estate-ground-layout.cjs');

const yardId = 'scene-linin-estate-courtyard';
const groundId = 'scene-linin-estate-ground-floor';
const doorSound = 'assets/stories/audio/esteros/toy-approved-v1/door.m4a';
const doorstep = {x: 52.18, y: 54.44};
const vestibule = {x: 51.3, y: 90};

const inspections = [
  {
    id: 'linin-ground-look-cloak', title: 'Вешалка', titleUk: 'Вішак', emotion: 'thinking',
    text: 'Побуду в плаще. Может, я ненадолго.',
    textUk: 'Побуду в плащі. Може, я ненадовго.'
  },
  {
    id: 'linin-ground-look-herbs', title: 'Сухая лаванда', titleUk: 'Суха лаванда', emotion: 'sad',
    text: 'Так пахли мамины рукава, когда она заплетала мне волосы.',
    textUk: 'Так пахли мамині рукави, коли вона заплітала мені косу.'
  },
  {
    id: 'linin-ground-look-chart', title: 'Карта на столе', titleUk: 'Мапа на столі', emotion: 'thinking',
    text: 'Спроси отца про любую точку на этой карте, и он расскажет всё до последней переправы. Спроси, будет ли он к ужину, — посмотрит на часы.',
    textUk: 'Спитай батька про будь-яку точку на цій мапі, і він розповість усе до останньої переправи. Спитай, чи буде на вечерю, — гляне на годинник.'
  }
];

function connectDoor(scene, destination, arrival, portal) {
  const story = scene.story;
  (story.arrivals ||= {})[destination] = {...arrival};
  const zones = story.zones ||= [];
  const previous = zones.find(zone => zone.id === portal.id);
  if (previous && previous.sceneId !== destination)
    throw Error('Existing door leads to another scene: ' + portal.id);
  const zone = {
    mode: 'click', once: false, markerVisible: false, restoreIfMissing: true,
    directPassage: true, sceneId: destination, sound: doorSound, soundOnArrival: true, volume: .32, ...portal
  };
  if (previous) Object.assign(previous, zone);
  else zones.push(zone);
}

function revise(episode) {
  const getScene = id => episode.scenes.find(record => record.id === id)?.scene;
  const yard = getScene(yardId);
  const floor = getScene(groundId);
  const hero = yard?.tokens.find(token => token.id === episode.heroTokenId);
  const porch = yard?.tokens.find(token => token.id === 'linin-estate-spot-porch');
  if (!floor || !hero?.image || !porch?.approachPath?.length)
    throw Error('Expected the existing first floor and the playable Verelay courtyard');
  if (floor.layers?.length && !floor.layers.some(layer =>
    layer.image === 'assets/stories/backgrounds/lin-in/estate/ground-floor.webp'))
    throw Error('First floor already has another authored layout');

  applyGroundLayout(floor, hero);
  if (yard.story.entryMusic) floor.story.entryMusic = structuredClone(yard.story.entryMusic);
  connectDoor(yard, groundId, {x: 49.1, y: 56}, {
    id: 'linin-estate-enter-house', name: 'Войти в дом', nameUk: 'Увійти до будинку',
    doorwayOutline: [[47.1,53.65],[47.1,44.8],[47.5,44.05],[48.45,43.4],
      [49.25,43.1],[50.2,43.4],[51.25,44.15],[51.35,44.85],[51.35,53.65]],
    ...doorstep, approachPath: [...structuredClone(porch.approachPath), [doorstep.x, doorstep.y]]
  });
  connectDoor(floor, yardId, vestibule, {
    id: 'linin-ground-exit-yard', name: 'Выйти во двор', nameUk: 'Вийти на подвір’я',
    doorwayOutline: [[47.1,94.55],[50.4,90.8],[50.8,91.25],[52.35,91.25],
      [52.7,90.8],[55.65,94.6],[55.65,98.8],[47.1,98.8]],
    x: 51.3, y: 92, approachPath: structuredClone(exitPath), approachShortcut: true
  });
  for (const [index, note] of inspections.entries()) {
    const prior = episode.nodes.find(node => node.id === note.id);
    if (prior && prior.editorSceneId !== groundId) throw Error('Inspection ID already used: ' + note.id);
    if (!prior) episode.nodes.push({
      ...note, editorSceneId: groundId, kind: 'dialogue', replayMode: 'once',
      speaker: 'lin-in', speakerName: 'Лин’Ин · про себя', speakerNameUk: 'Лін’Ін · подумки',
      showPortrait: true, firstShowPortrait: true, links: [], x: 80 + index * 260, y: 160
    });
  }
  if ([groundId, yardId].includes(episode.activeSceneId))
    episode.scene = structuredClone(getScene(episode.activeSceneId));
  return episode;
}

module.exports = {revise};
