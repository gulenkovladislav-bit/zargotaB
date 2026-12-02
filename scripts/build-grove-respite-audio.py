"""Build quiet grove cues from existing project recordings (Python stdlib only).

No downloads. The natural bed uses circular overlap-add, so its loop seam does
not contain a fade to silence or a click. See source.json for source provenance.
"""
from array import array
from pathlib import Path
import hashlib
import json
import math
import random
import wave

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'assets/stories/audio/esteros/grove-respite-v1'
RATE = 22050


def read(relative):
    path = ROOT / relative
    with wave.open(str(path), 'rb') as src:
        assert src.getsampwidth() == 2, path
        channels, rate = src.getnchannels(), src.getframerate()
        pcm = array('h', src.readframes(src.getnframes()))
    return [sum(pcm[i:i + channels]) / (32768 * channels)
            for i in range(0, len(pcm), channels)], rate


def resample(values, source_rate, speed=1):
    stride = source_rate * speed / RATE
    size = int((len(values) - 1) / stride)
    result = []
    for i in range(size):
        pos = i * stride
        lo = int(pos)
        result.append(values[lo] * (1 - pos + lo) + values[lo + 1] * (pos - lo))
    return result


def lowpass(values, cutoff):
    gain = 1 - math.exp(-2 * math.pi * cutoff / RATE)
    previous = 0
    result = []
    for value in values:
        previous += gain * (value - previous)
        result.append(previous)
    return result


def band(values, low, high):
    base = lowpass(values, low)
    return lowpass([a - b for a, b in zip(values, base)], high)


def fade(values, fade_in, fade_out):
    length = len(values)
    head, tail = max(1, int(fade_in * RATE)), max(1, int(fade_out * RATE))
    return [v * math.sin(math.pi * .5 * min(1, i / head)) ** 2
            * math.sin(math.pi * .5 * min(1, (length - 1 - i) / tail)) ** 2
            for i, v in enumerate(values)]


def db(value):
    return round(20 * math.log10(max(value, 1e-12)), 2)


def write(name, values, peak, loop=False):
    maximum = max(abs(v) for v in values)
    gain = peak / maximum if maximum else 1
    pcm = array('h', (round(max(-1, min(1, v * gain)) * 32767) for v in values))
    with wave.open(str(OUT / name), 'wb') as dst:
        dst.setnchannels(1)
        dst.setsampwidth(2)
        dst.setframerate(RATE)
        dst.writeframes(pcm.tobytes())
    peak_actual = max(abs(v) for v in pcm) / 32768
    rms = math.sqrt(sum((v / 32768) ** 2 for v in pcm) / len(pcm))
    result = {'file': name, 'durationSeconds': round(len(pcm) / RATE, 4),
              'sampleRate': RATE, 'channels': 1, 'bits': 16,
              'peakDbFS': db(peak_actual), 'rmsDbFS': db(rms),
              'peakLinear': round(peak_actual, 6), 'loop': loop,
              'sha256': hashlib.sha256((OUT / name).read_bytes()).hexdigest()}
    if loop:
        result['seamDeltaDbFS'] = db(abs(pcm[-1] - pcm[0]) / 32768)
        result['adjacentDeltaRmsDbFS'] = db(math.sqrt(sum(
            ((pcm[i] - pcm[i - 1]) / 32768) ** 2 for i in range(1, len(pcm))) / (len(pcm) - 1)))
    else:
        assert pcm[0] == pcm[-1] == 0
    assert peak_actual < .2
    return result


def source(path, **metadata):
    return {'path': path, 'sha256': hashlib.sha256((ROOT / path).read_bytes()).hexdigest(), **metadata}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    reeds_path = 'assets/stories/audio/esteros/route-v1/reeds-rush.wav'
    grass_path = 'assets/stories/audio/surfaces/recorded-v1/grass-01.wav'
    dirt_path = 'assets/stories/audio/surfaces/recorded-v1/dirt-01.wav'
    breath_path = 'assets/stories/audio/esteros/village-mora/breath-behind-door.wav'
    reeds, rate = read(reeds_path)
    reeds = band(resample(reeds, rate), 180, 3600)
    # Limit the isolated rustle's sharpest transients before overlapping it.
    rms = math.sqrt(sum(v * v for v in reeds) / len(reeds))
    ceiling = max(.0001, rms * 3.5)
    reeds = [ceiling * math.tanh(v / ceiling) for v in reeds]
    bed = [0.0] * (RATE * 18)
    rng = random.Random(150311)
    for i in range(36):
        grain = resample(reeds, RATE, rng.uniform(.70, 1.06))
        grain = fade(grain, .38, .45)
        offset = int((i * .5 + rng.uniform(-.15, .15)) * RATE)
        gain = rng.uniform(.50, .85)
        for j, value in enumerate(grain):
            bed[(offset + j) % len(bed)] += value * gain
    calm = write('calm-loop.wav', bed, .105, loop=True)
    calm['processing'] = 'Existing reed rustle only; 180 Hz high-pass, 3.6 kHz low-pass, soft transient reduction, forward grains at 0.70–1.06 speed with irregular circular overlap and cosine fades; no tones, music, voices, or synthetic noise.'
    calm['sources'] = [source(reeds_path, derivedFrom='assets/stories/audio/Bushes1.mp3',
                              preparationScript='scripts/esteros-route-audio.cjs',
                              license='Unknown in existing repository records; not asserted CC0')]

    grass, gr = read(grass_path)
    dirt, dr = read(dirt_path)
    grass = resample(grass, gr, .91)
    dirt = resample(dirt, dr, .96)
    step = [0.0] * int(RATE * .7)
    for values, gain, offset in [(grass, .75, .012), (dirt, .30, .035)]:
        start = int(offset * RATE)
        for i, value in enumerate(values):
            if start + i < len(step):
                step[start + i] += value * gain
    step = fade(band(step, 130, 4600), .012, .15)
    stray = write('stray-step.wav', step, .18)
    stray['processing'] = 'One overlapping grass/dirt footfall with 23 ms transient spacing, slightly slowed; softened treble, no added reverb, sharp attack, or repeated steps; 12 ms/150 ms fades.'
    stray['sources'] = [
        source(grass_path, author='EminYILDIRIM', source='https://freesound.org/people/EminYILDIRIM/sounds/535467/', license='CC0', provenance='assets/stories/audio/surfaces/recorded-v1/sources.json'),
        source(dirt_path, author='aglinder', source='https://freesound.org/people/aglinder/sounds/264474/', license='CC0', provenance='assets/stories/audio/surfaces/recorded-v1/sources.json')]

    breathing, br = read(breath_path)
    breathing = fade(band(resample(breathing, br, .94), 85, 3900), .18, .55)
    breath = write('breath.wav', breathing, .12)
    breath['processing'] = 'One recorded breath at 0.94 speed, 85 Hz high-pass and 3.9 kHz low-pass, gentle 180 ms/550 ms fades; no tonal layer, echo, or impact.'
    breath['sources'] = [source(breath_path, author='OwlStorm', source='https://freesound.org/people/OwlStorm/sounds/151215/', license='CC0 1.0', provenance='assets/stories/audio/esteros/village-mora/sources.json')]
    manifest = {'purpose': 'False respite and slowly unsettling grove sound cues.',
                'generator': 'scripts/build-grove-respite-audio.py',
                'provenancePolicy': 'Metadata copied from existing project source records; no remote license verification performed.',
                'runtimeNote': 'Use mixer fades for calm-loop. One-shots are quiet recordings, not jump-scare stingers. Delay and spatial placement belong to scene events.',
                'files': [calm, stray, breath]}
    (OUT / 'source.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n')
    for item in manifest['files']:
        print(json.dumps({k: v for k, v in item.items() if k not in ['sources', 'processing', 'sha256']}, ensure_ascii=False))


if __name__ == '__main__':
    main()
