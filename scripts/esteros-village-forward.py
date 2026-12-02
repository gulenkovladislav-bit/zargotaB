#!/usr/bin/env python3
"""Make the village route one way without changing inspections or authored geometry."""
import copy,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'output/village-forward-review'
before=json.loads((OUT/'before.exchange.json').read_text());after=copy.deepcopy(before);p=after['episode']
chain=['scene-esteros-route-village-path','scene-esteros-gnilushino','scene-esteros-village-well','scene-esteros-village-outskirts','scene-esteros-home-yard-day'];p.setdefault('presentation',{})['forwardTravelChain']=chain
changes={
 chain[1]:('village-to-bridge','village-to-well',chain[2],[[55,88],[55,70],[50,60],[57,54],[62,45],[58,32],[59,23],[57,14]]),
 chain[2]:('well-to-entrance','well-to-outskirts',chain[3],[[56,88],[58,66],[55,53],[52,39],[52,26],[48,12]]),
 chain[3]:('outskirts-to-well','outskirts-home',chain[4],[[68,88],[64,65],[63,53],[65,46],[59,42],[49,36],[39,31],[32,31]]),
 chain[4]:('home-day-back','home-day-door-repeat','scene-esteros-family-hut',[[60,75],[56,57],[50,47]])}
for r in p['scenes']:
 if r['id'] not in changes:continue
 back,forward,target,path=changes[r['id']];s=r['scene']['story'];s['forwardOnlyTargets']=[target];s['zones']=[z for z in s['zones'] if z['id']!=back]
 z=next(z for z in s['zones'] if z['id']==forward);z['mode']='passage';z['approachPath']=path
 for previous in list(s.get('arrivals',{})):
  if previous in chain and chain.index(previous)>chain.index(r['id']):del s['arrivals'][previous]
p['scene']=copy.deepcopy(next(r['scene'] for r in p['scenes'] if r['id']==p['activeSceneId']))
assert p['nodes']==before['episode']['nodes'];assert p['storyItems']==before['episode']['storyItems']
for a,b in zip(before['episode']['scenes'],p['scenes']):
 if a['id'] not in changes:assert a==b
(OUT/'after.exchange.json').write_text(json.dumps(after,ensure_ascii=False,indent=2)+'\n');print('Four backward gates removed; forward gates clickable and routed; dialogue and custom geometry retained.')
