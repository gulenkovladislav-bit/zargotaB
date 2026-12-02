"""Install the approved dark portrait set without changing dialogue or token geometry."""
import copy
import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'output/imagegen/esteros-dark-emotions-v1'
BASE = 'assets/stories/portraits/esteros-meshchera-v1/'
SPEAKER = 'esteros-child-thoughts'
FILES = {
    'weary': '01-neutral.png', 'speaking': '02-speaking.png',
    'thinking': '03-thinking.png', 'sad': '04-sad.png',
    'angry': '05-angry.png', 'worried': '06-anxious.png',
    'hopeful': '07-faint-smile.png', 'speaking-calm': '08-speaking-calm-tired.png',
    'neutral': '09-neutral-tired.png',
}
ALIASES = {'map-sad': 'sad', 'tense': 'angry', 'doubtful': 'thinking'}
LABELS = {
    'weary': ('Усталость и печаль', 'Утома та смуток'),
    'speaking': ('Говорит', 'Говорить'),
    'thinking': ('Задумался', 'Замислився'),
    'speaking-calm': ('Говорит спокойно и устало', 'Говорить спокійно та втомлено'),
    'neutral': ('Усталое лицо без эмоций', 'Втомлене обличчя без емоцій'),
}

def patch(original):
    episode = copy.deepcopy(original)
    actor = episode['speakers'][SPEAKER]
    old_paths = {actor['portrait']} | {e['portrait'] for e in actor['emotions'].values()}
    mapping = {key: BASE + FILES[value] for key, value in ALIASES.items()}
    mapping.update({key: BASE + file for key, file in FILES.items()})
    assert set(actor['emotions']) <= set(mapping), 'Review unmapped emotions first'
    actor['portrait'] = mapping['neutral']
    for key, emotion in actor['emotions'].items():
        emotion['portrait'] = mapping[key]
    for key, (ru, uk) in LABELS.items():
        if key not in actor['emotions']:
            actor['emotions'][key] = dict(name=ru, nameUk=uk, portrait=mapping[key], position='50% 50%', zoom=1)
    for node in episode['nodes']:
        for page in [node] + node.get('slides', []):
            if page.get('speaker', node.get('speaker')) == SPEAKER and page.get('portrait') in old_paths:
                page['portrait'] = mapping.get(page.get('emotion') or node.get('emotion'), mapping['neutral'])
    for scene in [episode.get('scene', {})] + [s['scene'] for s in episode.get('scenes', [])]:
        for token in scene.get('tokens', []):
            if token.get('id') == episode['heroTokenId']:
                token['image'] = mapping['neutral']
    if episode.get('player', {}).get('portrait') in old_paths:
        episode['player']['portrait'] = mapping['neutral']
    return episode

def verify(before, after):
    # Removing only allowed portrait changes must reconstruct the complete original.
    restored = copy.deepcopy(after)
    restored['speakers'][SPEAKER] = before['speakers'][SPEAKER]
    for old, new in zip(before['nodes'], restored['nodes']):
        for a, b in zip([old]+old.get('slides', []), [new]+new.get('slides', [])):
            if 'portrait' in a:
                b['portrait'] = a['portrait']
    for a, b in zip([before.get('scene', {})]+[s['scene'] for s in before['scenes']],
                    [restored.get('scene', {})]+[s['scene'] for s in restored['scenes']]):
        for old, new in zip(a.get('tokens', []), b.get('tokens', [])):
            if old.get('id') == before['heroTokenId']:
                new['image'] = old['image']
    restored['player']['portrait'] = before['player']['portrait']
    assert restored == before, 'An unrelated field changed'
    actor = after['speakers'][SPEAKER]
    for node in after['nodes']:
        for page in [node] + node.get('slides', []):
            if page.get('speaker', node.get('speaker')) == SPEAKER:
                emotion = page.get('emotion', node.get('emotion'))
                assert not emotion or emotion in actor['emotions'], emotion
    for p in [actor['portrait']] + [v['portrait'] for v in actor['emotions'].values()]:
        assert (ROOT / p).is_file(), p

if __name__ == '__main__':
    source, output = map(Path, sys.argv[1:])
    envelope = json.loads(source.read_text())
    before = envelope['episode']
    target = ROOT / BASE
    target.mkdir(parents=True, exist_ok=True)
    for file in FILES.values():
        dst, src = target / file, SOURCE / file
        if dst.exists():
            assert dst.read_bytes() == src.read_bytes(), dst
        else:
            shutil.copy2(src, dst)
    envelope['episode'] = patch(before)
    verify(before, envelope['episode'])
    assert not output.exists(), output
    output.write_text(json.dumps(envelope, ensure_ascii=False, indent=2)+'\n')
    print(f'Validated: {len(FILES)} portraits; dialogue text, emotion IDs and token geometry unchanged. {output}')
