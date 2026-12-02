'use strict';

const boblin = 'lin-in-goblin-friend';
const portraits = 'assets/stories/portraits/lin-in-boblin-v1/';
const rustleId = 'linin-boblin-emergence-rustle';

function revise(episode) {
  const discovery = episode.nodes.find(n => n.id === 'linin-courtyard-bush-discovery');
  const greeting = episode.nodes.find(n => n.id === 'linin-courtyard-at-the-hedge');
  const emotions = episode.speakers[boblin]?.emotions;
  if (!greeting || !discovery || !emotions) throw Error('Missing Boblin courtyard encounter');
  const actions = discovery.afterWorldActions.filter(a => a.actionId !== rustleId);
  const emerge = actions.findIndex(a => a.type === 'move' && a.arrival === 'throughFoliage');
  if (emerge < 0) throw Error('Missing emergence from the hedge');
  actions.splice(emerge, 0, {type:'sound', actionId:rustleId, sound:'assets/stories/audio/Bushes1.mp3'});
  discovery.afterWorldActions = actions;

  emotions.greeting = {
    name:'Окликает', nameUk:'Гукає', position:'50% 50%', zoom:1,
    portrait:portraits+'greeting.webp', animatedPortrait:portraits+'greeting-nod.webp'
  };
  Object.assign(greeting, {emotion:'greeting', text:'Эй! Лин’Ин! Сюда!', textUk:'Гей! Лін’Ін! Сюди!'});
  const hush = {
    beatId:'linin-boblin-hush', speaker:boblin, emotion:'quiet', showPortrait:true,
    speakerName:'Боблин · шёпотом', speakerNameUk:'Боблін · пошепки',
    text:'Блин. Точно. Нельзя шуметь. Нельзя шуметь.',
    textUk:'Блін. Точно. Не можна шуміти. Не можна шуміти.'
  };
  greeting.slides = [hush,...greeting.slides.filter(s => s.beatId !== hush.beatId)];
  return episode;
}

module.exports = {revise};
