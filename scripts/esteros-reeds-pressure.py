"""Update only reeds staging against a fresh editor snapshot."""
import copy,json,sys
from pathlib import Path
before=json.loads(Path(sys.argv[1]).read_text());after=copy.deepcopy(before);p=after['episode'];sid='scene-esteros-route-reeds';s=next(r['scene'] for r in p['scenes'] if r['id']==sid)
s['story']['tokenAmbush']['advance']={'step':2.5,'pauseSeconds':2.8,'stopY':28}
s['story']['tokenAmbush']['music']={'action':'play','sound':'assets/stories/audio/esteros/route-v1/reeds-tension-loop.wav','loop':True,'volume':.65,'fadeInMs':350,'fadeOutMs':1200,'duck':True,'duckVolume':.16,'scope':'reeds-ambush'}
positions={'route-point-net':(35.5,56),'route-point-pool':(67,40),'route-point-shells':(64,52),'worm-point-route-reeds-1':(44,73),'worm-point-route-reeds-2':(57,63)}
for t in s['tokens']:
 if t['id'] in positions:t['x'],t['y']=positions[t['id']]
for d in s['story']['decorations']:
 if d['kind']=='swampMist':d['count']=3
# The mother's original warning promises a return only before the encounter.
# During the ambush use the already-authored observation without that second page.
n=next(n for n in p['nodes'] if n['id']=='route-reeds-passage-notice')
n['repeatRoutes']=[r for r in n.get('repeatRoutes',[]) if r.get('requires')!='route-lurker-met']+[{'requires':'route-lurker-met','to':'route-reeds-passage-threat'}]
if not any(n['id']=='route-reeds-passage-threat' for n in p['nodes']):
 q=copy.deepcopy(n);q.update(id='route-reeds-passage-threat',slides=[],repeatRoutes=[],x=2100,y=3400);p['nodes'].append(q)
if p['activeSceneId']==sid:p['scene']=copy.deepcopy(s)
for r in before['episode']['scenes']:
 if r['id']!=sid:assert r==next(v for v in p['scenes'] if v['id']==r['id'])
for n in before['episode']['nodes']:
 if n['id']!='route-reeds-passage-notice':assert n==next(v for v in p['nodes'] if v['id']==n['id'])
Path(sys.argv[2]).write_text(json.dumps(after,ensure_ascii=False,indent=2)+'\n')
print('Prepared: reeds-only staging, pressure and music; author text preserved.')
