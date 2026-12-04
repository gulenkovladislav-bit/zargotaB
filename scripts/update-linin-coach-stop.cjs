'use strict';

function revise(episode) {
  const sceneId = 'scene-linin-coach-interior';
  const record = episode.scenes.find(scene => scene.id === sceneId);
  const alone = episode.nodes.find(node => node.id === 'linin-coach-alone');
  const arrivals = episode.nodes.flatMap(node => (node.links || []).filter(link => link.to === alone?.id));
  const onward = alone?.links.find(link => link.id === 'linin-ride-alone');
  const hideId = 'linin-hide-coach-passenger-at-farewell';
  const hide = alone?.beforeWorldActions?.find(action => action.actionId === hideId);
  if (!record || !arrivals.length || !onward || !hide) throw Error('Missing coach, departure link or passenger exit');

  // The call to stop belongs to the decision to let Boblin off. Looking at a
  // prop or waiting during another line cannot start an arrival or a door cue.
  alone.stopWagon = true;
  alone.resumeAfterPassengerExit = true;
  onward.showLabel = true;
  onward.resumeWagon = true;
  const sequence = [
    {actionId:'linin-coach-exit-music', type:'music', musicEvent:{action:'stop', fadeOutMs:1500}},
    {actionId:'linin-coach-brake', type:'wait', durationMs:1230},
    {actionId:'linin-coach-exit-door', type:'sound', sound:'assets/stories/audio/lin-in/stagecoach-door.wav'},
    {actionId:'linin-coach-door-opens', type:'wait', durationMs:170},
    {...hide,departure:'coachDoor'},
    // Let the latch finish even when reduced motion shortens the blackout.
    {actionId:'linin-coach-door-closes', type:'wait', durationMs:1350}
  ];
  const owned = new Set(sequence.map(action => action.actionId));
  alone.beforeWorldActions = alone.beforeWorldActions.flatMap(action =>
    action.actionId === hideId ? sequence : owned.has(action.actionId) ? [] : [action]);

  const scenes = [record.scene];
  if (episode.activeSceneId === sceneId && episode.scene && episode.scene !== record.scene) scenes.push(episode.scene);
  for (const scene of scenes) {
    scene.story.zones = (scene.story.zones || []).filter(zone => zone.id !== 'linin-home-at-the-gate');
  }
  return episode;
}

module.exports = {revise};
