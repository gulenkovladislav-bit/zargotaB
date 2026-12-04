"""Deterministic, quiet procedural root/soil foley; no third-party recordings."""
import math, random, wave, struct, json
from pathlib import Path
out=Path('assets/stories/audio/esteros/root-pull');out.mkdir(parents=True,exist_ok=True)
sr=44100
specs={'rock':(.42,17,.18),'strain':(.32,29,.16),'break':(.48,41,.23),'release':(.68,53,.22),'found':(.45,61,.16)}
for name,(duration,seed,peak) in specs.items():
 rng=random.Random(seed);low=0;vals=[]
 pulses=[(rng.uniform(.02,duration*.7),rng.uniform(.004,.022),rng.uniform(.2,1)) for _ in range(14 if name in ('break','strain') else 25)]
 for n in range(int(sr*duration)):
  t=n/sr;noise=rng.uniform(-1,1);low+=.09*(noise-low)
  env=math.sin(math.pi*t/duration)**1.5
  grain=sum(a*math.exp(-abs(t-c)/w) for c,w,a in pulses)
  v=(low*1.8+noise*(.14 if name in ('rock','found','release') else .32))*env*grain
  if name=='release':v+=low*2.2*math.exp(-((t-.13)/.07)**2)
  vals.append(v)
 gain=peak/max(abs(x) for x in vals)
 with wave.open(str(out/(name+'.wav')),'wb') as f:
  f.setnchannels(1);f.setsampwidth(2);f.setframerate(sr);f.writeframes(b''.join(struct.pack('<h',round(v*gain*32767)) for v in vals))
(out/'source.json').write_text(json.dumps({'source':'Procedural noise foley generated locally','script':'scripts/generate-root-foley.py','peakAmplitudeMax':.23,'sampleRate':sr},indent=2)+'\n')
