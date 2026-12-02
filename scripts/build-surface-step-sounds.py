"""Original procedural step cues; no recordings or third-party samples."""
import math, random, struct, wave
from pathlib import Path
root=Path(__file__).resolve().parent.parent/'assets/stories/audio/surfaces'
root.mkdir(parents=True,exist_ok=True)
rate=24000
for kind in ('water','grass'):
 rng=random.Random(813 if kind=='water' else 217)
 duration=.32 if kind=='water' else .23
 data=[]; low=0; previous=0
 bubbles=[(rng.uniform(.015,.2),rng.uniform(260,1000),rng.uniform(.015,.055)) for _ in range(12)]
 for i in range(int(rate*duration)):
  t=i/rate;noise=rng.uniform(-1,1);low=.84*low+.16*noise
  env=min(1,t/.012)*max(0,1-t/duration)**1.8
  if kind=='water':
   v=.3*low+.05*noise
   for start,freq,decay in bubbles:
    u=t-start
    if u>=0:v+=.08*math.sin(2*math.pi*(freq*u+freq*1.4*u*u))*math.exp(-u/decay)*min(1,u/.003)
  else:
   v=.12*(noise-previous)+.24*low
   v*=.55+.45*math.sin(t*160)**2
  v+=.04*math.sin(2*math.pi*95*t)*math.exp(-t/ .035)
  previous=noise;data.append(v*env)
 peak=max(map(abs,data));data=[v*.32/peak for v in data]
 with wave.open(str(root/(kind+'-step.wav')),'wb') as f:
  f.setnchannels(1);f.setsampwidth(2);f.setframerate(rate);f.writeframes(b''.join(struct.pack('<h',round(v*32767)) for v in data))
 print(kind,round(duration,2),'seconds; peak -9.9 dBFS')
