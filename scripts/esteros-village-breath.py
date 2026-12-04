#!/usr/bin/env python3
"""Derive a quieter, slowing breath sequence from the project's CC0 recording."""
import array,json,wave
from pathlib import Path
p=Path(__file__).resolve().parent.parent/'assets/stories/audio/esteros/village-mora'
with wave.open(str(p/'breath-behind-door.wav')) as w:
    assert w.getnchannels()==1 and w.getsampwidth()==2
    rate=w.getframerate();src=array.array('h',w.readframes(w.getnframes()))
out=array.array('h');segments=[]
for speed,gain,gap in [(1,.9,.7),(.9,.65,1.4),(.79,.4,2.2),(.68,.16,0)]:
    start=len(out)/rate;count=int((len(src)-1)/speed);peak=0
    for j in range(count):
        pos=j*speed;i=int(pos);f=pos-i
        fade=min(1,j/(rate*.08),(count-1-j)/(rate*.25))
        v=round((src[i]*(1-f)+src[i+1]*f)*gain*max(0,fade))
        out.append(v);peak=max(peak,abs(v))
    segments.append(dict(start=start,duration=count/rate,peak=peak/32768,speed=speed))
    out.extend([0]*int(gap*rate))
name='breath-fading-behind-door.wav'
with wave.open(str(p/name),'wb') as w:
    w.setnchannels(1);w.setsampwidth(2);w.setframerate(rate);w.writeframes(out.tobytes())
items=json.loads((p/'sources.json').read_text());items=[i for i in items if i['file']!=name]
items.append(dict(file=name,author='OwlStorm',source='https://freesound.org/people/OwlStorm/sounds/151215/',license='CC0 1.0',derivedFrom='breath-behind-door.wav',processing='Four progressively slower and quieter phrases; increasing silent pauses; faded edges; no normalization boost',duration=len(out)/rate,segments=segments))
(p/'sources.json').write_text(json.dumps(items,ensure_ascii=False,indent=2)+'\n')
print(json.dumps(items[-1],indent=2))
