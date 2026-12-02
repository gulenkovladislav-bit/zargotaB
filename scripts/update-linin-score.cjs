'use strict';

const directory = 'assets/stories/audio/lin-in/';
const introTrack = directory+'franks-choice-slowed.mp3';
const lectureTrack = directory+'nemesis-albis.mp3';
const introVolume = .40;
const deskVolume = .32;
const lectureVolume = .28;
const freeRoamTheme = {
  action:'play', sound:directory+'courtyard-freeroam.mp3', scope:'scene',
  loop:true, duck:false, volume:.36, fadeInMs:1300, fadeOutMs:850
};
const goblinTheme = {
  action:'play', sound:directory+'boblin-theme.mp3', scope:'episode', continueIfPlaying:true,
  loop:true, duck:false, volume:.255, fadeInMs:650, fadeOutMs:850
};

function reviseMusicLevels(episode) {
  const levels = new Map([[freeRoamTheme.sound,freeRoamTheme.volume],[goblinTheme.sound,goblinTheme.volume],[lectureTrack,lectureVolume]]);
  function setLevel(cue) {
    if (cue && levels.has(cue.sound)) cue.volume=levels.get(cue.sound);
  }
  function adjustScene(id, scene) {
    const story=scene?.story;
    if (!story) return;
    if (story.ambience===introTrack) {
      if (id===episode.intro.sceneId) story.volume=introVolume;
      if (id===episode.intro.afterSceneId) story.volume=deskVolume;
    }
    setLevel(story.ambienceThen);
    setLevel(story.entryMusic);
  }
  episode.intro.gameplayAmbienceVolume=deskVolume;
  for (const record of episode.scenes) adjustScene(record.id,record.scene);
  adjustScene(episode.activeSceneId,episode.scene);
  for (const node of episode.nodes) {
    for (const page of [node,...(node.slides||[])]) {
      setLevel(page.musicEvent);
      for (const actions of [page.beforeWorldActions,page.afterWorldActions,page.afterPageActions]) {
        for (const action of actions||[]) setLevel(action.musicEvent);
      }
    }
  }
  return episode;
}

function resumeSoloScore(episode) {
  const alone=episode.nodes.find(node=>node.id==='linin-coach-alone');
  if(!alone?.resumeAfterPassengerExit)throw new Error('Missing solo departure after the passenger exit');
  // This line appears after the door closes, as the wagon starts moving again.
  alone.musicEvent={...freeRoamTheme,continueIfPlaying:true};
  return episode;
}

function revise(episode) {
  const scene = id => {
    const story = episode.scenes.find(record => record.id===id)?.scene.story;
    if (!story) throw new Error('Missing score scene '+id);
    return story;
  };
  const intro = episode.intro.sceneId;
  const lecture = episode.intro.afterSceneId;
  for (const id of [intro, lecture]) {
    const story = scene(id);
    if (story.ambience!==introTrack) throw new Error('Unexpected opening score');
    Object.assign(story, {ambienceLoop:false, ambienceThen:{sound:lectureTrack,volume:lectureVolume,fadeOutMs:3500,fadeInMs:1250}});
  }
  const yard = 'scene-linin-university-courtyard';
  scene(yard).entryMusic = {...freeRoamTheme, unless:'linin-boblin-found'};
  const discovery = episode.nodes.find(node => node.id==='linin-courtyard-bush-discovery');
  const actions = discovery.afterWorldActions;
  const cueId = 'linin-boblin-emergence-theme';
  const oldCue = actions.find(action=>action.actionId===cueId);
  if(oldCue) Object.assign(oldCue.musicEvent,goblinTheme);
  else {
    const emerge = actions.findIndex(action=>action.arrival==='throughFoliage');
    if(emerge<0)throw new Error('Boblin emergence action missing');
    actions.splice(emerge,0,{type:'music',actionId:cueId,musicEvent:{...goblinTheme}});
  }
  // Also play the correct score when a test starts directly on a conversation.
  for(const id of ['linin-courtyard-at-the-hedge','linin-coach-boblin-ride']){
    const node=episode.nodes.find(n=>n.id===id);
    node.musicEvent={...goblinTheme};
  }
  const active=episode.activeSceneId;
  if([intro,lecture,yard].includes(active) && episode.scene && episode.scene!==episode.scenes.find(record=>record.id===active).scene){
    const key=active===yard?'entryMusic':'ambienceThen';
    episode.scene.story[key]=structuredClone(scene(active)[key]);
    if(active!==yard)episode.scene.story.ambienceLoop=false;
  }
  resumeSoloScore(episode);
  return reviseMusicLevels(episode);
}
module.exports={revise,resumeSoloScore,reviseMusicLevels};
