#!/usr/bin/env python3
import copy,importlib.util,json,sys
from pathlib import Path
spec=importlib.util.spec_from_file_location('voices','scripts/esteros-village-voices.py');m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
a=json.loads(Path(sys.argv[1]).read_text());b=m.patch(a);e=b['episode'];old=a['episode']
assert m.patch(b)==b,'Patch must be idempotent'
changed={n['id'] for n in e['nodes'] if n not in old['nodes']}
assert all(i.startswith(m.P) or i in ('home-mother-informed','home-marsh-rumor') for i in changed)
for k in old:
    if k not in ('nodes','speakers','scenes','scene'):assert old[k]==e[k],k
for s in old['scenes']:
    new=next(x for x in e['scenes'] if x['id']==s['id'])
    if s['id'] not in (m.STREET,m.WELL,m.EDGE,m.BRIDGE):assert s==new,s['id']
    for z in s['scene'].get('story',{}).get('zones',[]):
        if not z.get('sceneId'):assert z in new['scene']['story']['zones'],z['id']
    for t in s['scene'].get('tokens',[]):
        if not t['id'].startswith(m.P):assert t in new['scene']['tokens'],t['id']
for n in e['nodes']:
    if not n['id'].startswith(m.P):continue
    for p in [n]+n.get('slides',[]):
        assert p.get('text') and p.get('textUk'),n['id']
        assert p['speaker'] in e['speakers'],p['speaker']
        if p.get('portrait'):assert Path(p['portrait']).is_file()
    if n.get('sound'):assert Path(n['sound']).is_file()
for id in ('worker','worker-repeat','worker-report'):
    n=next(n for n in e['nodes'] if n['id']==m.P+id)
    assert not n['links']
    assert all('мам' not in p['text'].lower() for p in [n]+n['slides'])
for s in e['scenes']:
    if s['id'] in (m.STREET,m.WELL,m.EDGE,m.BRIDGE):
        for z in s['scene']['story']['zones']:
            if z.get('sceneId'):assert z['mode']=='enter' and z['marker']=='?'
print('PASS idempotence, untouched zones/quests/other scenes, bilingual pages, speaker and asset references, transition configuration')
