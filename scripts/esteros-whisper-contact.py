#!/usr/bin/env python3
"""Build the approved contact encounter from a fresh exchange snapshot."""
import copy
import json
import sys
from pathlib import Path

source, destination = map(Path, sys.argv[1:3])
before = json.loads(source.read_text())
after = copy.deepcopy(before)
episode = after['episode']
sid = 'scene-esteros-route-whisper-wood'
scene = next(s['scene'] for s in episode['scenes'] if s['id'] == sid)
cfg = scene['story']['dreadEncounter']
cfg['approach']['enabled'] = False
cfg['contact'] = {
    'enabled': True, 'inviteAfterSeconds': 16, 'focusX': 49, 'focusY': 24,
    'approachDistance': 9, 'retreatDistance': 10, 'defeatSeconds': 2.8,
    'dialogueNodeIds': ['whisper-contact-first', 'whisper-contact-second', 'whisper-contact-third', 'whisper-contact-last'],
    'repeatNodeId': 'whisper-contact-return',
    'warningNodeIds': ['route-grove-warning-nearer', 'route-grove-warning-run', 'whisper-contact-warning-last'],
    'retreatNodeId': 'whisper-contact-retreated',
    'poses': [
        {'x': 49, 'y': 28, 'height': 130, 'opacity': .48},
        {'x': 54, 'y': 38, 'height': 188, 'opacity': .67},
        {'x': 43, 'y': 50, 'height': 250, 'opacity': .83},
        {'x': 55, 'y': 63, 'height': 315, 'opacity': .96}
    ]
}
episode['speakers']['whisper-contact-voice'] = {'name': 'Голос', 'nameUk': 'Голос', 'portrait': '', 'emotions': {}}
nodes = []

def line(ru, uk, voice=False, emotion='worried'):
    return {'text': ru, 'textUk': uk, 'speaker': 'whisper-contact-voice' if voice else 'esteros-child-thoughts',
            'emotion': '' if voice else emotion, 'showPortrait': not voice, 'portraitOverride': False}

def node(key, title, title_uk, pages, links=None):
    # Decisions get their own beat so both answers remain visible at mobile size.
    if links and len(links) > 1:
        pages = pages + [{**line('', ''), 'kind': 'choice'}]
    n = {'id': key, 'title': title, 'titleUk': title_uk, 'kind': 'dialogue',
         'textSpeed': 43, 'textAnimation': 'typewriter', 'imageMotion': 'none',
         'branchOverride': True, 'editorSceneId': sid, 'x': 2100 + len(nodes) % 4 * 390,
         'y': 4750 + len(nodes) // 4 * 330, 'links': links or [], 'slides': pages[1:], **pages[0]}
    nodes.append(n)
    return n

def choice(key, ru, uk, target, action=None):
    c = {'id': key, 'label': ru, 'labelUk': uk, 'to': target}
    if action: c['dreadAction'] = action
    return c

def close(key, ru='Оглядеться', uk='Озирнутися'):
    return {'id': key + '-close', 'label': ru, 'labelUk': uk, 'to': '', 'effect': key + '-read'}

silence = lambda key: choice(key + '-silence', 'Промолчать и отвести взгляд', 'Промовчати й відвести погляд', 'whisper-contact-silence', 'break')
listen = lambda key: choice(key + '-listen', 'Прислушаться, не отвечая', 'Прислухатися, не відповідаючи', 'whisper-contact-listen', 'listen')

node('whisper-contact-first', 'Голос без стороны', 'Голос без напрямку', [
    line('Ты меня слышишь?', 'Ти мене чуєш?', True),
    line('Слова совсем рядом. Но я не слышу, с какой стороны.', 'Слова зовсім поруч. Але я не чую, з якого боку.'),
    line('Как будто я сам это подумал. Только я этого не думал.', 'Ніби я сам це подумав. Тільки я цього не думав.')
], [choice('whisper-first-answer', '«Кто здесь?»', '«Хто тут?»', 'whisper-contact-reaction-one', 'answer'), listen('whisper-first'), silence('whisper-first')])

node('whisper-contact-return', 'Снова прислушаться', 'Знову прислухатися', [
    line('Опять этот голос. Он всё ещё ждёт ответа.', 'Знову цей голос. Він досі чекає відповіді.')
], [choice('whisper-return-answer', '«Ты всё ещё здесь?»', '«Ти досі тут?»', 'whisper-contact-reaction-one', 'answer'), listen('whisper-return'), silence('whisper-return')])

node('whisper-contact-reaction-one', 'После ответа', 'Після відповіді', [
    line('Он был дальше. Я ответил — и он уже у другого дерева.', 'Він був далі. Я відповів — і він уже біля іншого дерева.'),
    line('Я не слышал ни одного шага. Не надо было отзываться.', 'Я не чув жодного кроку. Не треба було озиватися.')
], [close('whisper-reaction-one')])

node('whisper-contact-second', 'Он ждёт', 'Він чекає', [
    line('Не уходи.', 'Не йди.', True),
    line('После моего ответа он стал ближе. А теперь хочет, чтобы я остался.', 'Після моєї відповіді він став ближче. А тепер хоче, щоб я лишився.')
], [choice('whisper-second-answer', '«Что тебе нужно?»', '«Що тобі треба?»', 'whisper-contact-reaction-two', 'answer'), listen('whisper-second'), silence('whisper-second')])

node('whisper-contact-reaction-two', 'Чужой голос во рту', 'Чужий голос у роті', [
    line('Я сказал это вслух. И голос повторил — прямо у меня во рту.', 'Я сказав це вголос. І голос повторив — просто в мене в роті.'),
    line('С каждым ответом он ближе. Хватит. Тропа ещё за спиной.', 'З кожною відповіддю він ближче. Досить. Стежка ще за спиною.')
], [close('whisper-reaction-two')])

node('whisper-contact-third', 'Слишком близко', 'Надто близько', [
    line('Ещё раз.', 'Ще раз.', True),
    line('Он хочет снова услышать меня. Я уже знаю, что будет после ответа.', 'Він хоче знову почути мене. Я вже знаю, що буде після відповіді.')
], [choice('whisper-third-answer', '«Я тебя слышу»', '«Я тебе чую»', 'whisper-contact-reaction-three', 'answer'), silence('whisper-third')])

node('whisper-contact-reaction-three', 'Холод внутри', 'Холод усередині', [
    line('Холод уже в груди. Я дышу, но почти не слышу себя.', 'Холод уже в грудях. Я дихаю, але майже не чую себе.'),
    line('Я ещё могу уйти. Только не отвечать. И не идти к нему.', 'Я ще можу піти. Тільки не відповідати. І не йти до нього.')
], [close('whisper-reaction-three', 'Вернуться к тропе', 'Повернутися до стежки')])

node('whisper-contact-last', 'Последний ответ', 'Остання відповідь', [
    line('Скажи ещё.', 'Скажи ще.', True),
    line('Он уже здесь. Я едва слышу собственный голос. Надо молчать.', 'Він уже тут. Я ледь чую власний голос. Треба мовчати.')
], [silence('whisper-last'), choice('whisper-last-answer', 'Всё-таки ответить: «Я здесь»', 'Усе-таки відповісти: «Я тут»', 'whisper-contact-lost', 'yield')])

node('whisper-contact-lost', 'Ответа больше нет', 'Відповіді більше немає', [
    line('Я хотел сказать ещё что-то. Голос уже говорил без меня.', 'Я хотів сказати ще щось. Голос уже говорив без мене.')
], [close('whisper-lost', '…', '…')])

node('whisper-contact-silence', 'Сжать губы', 'Стиснути губи', [
    line('Я стиснул губы. Смотрю на тропу. По ней и пойду.', 'Я стиснув губи. Дивлюся на стежку. Нею й піду.')
], [close('whisper-silence', 'Вернуться к движению', 'Повернутися до руху')])

node('whisper-contact-listen', 'Не произносить ни слова', 'Не вимовляти ні слова', [
    line('Шёпот не становится громче. Просто всё остальное слышно хуже.', 'Шепіт не стає гучнішим. Просто все інше чути гірше.'),
    line('Я ничего не сказал. Пусть ждёт.', 'Я нічого не сказав. Нехай чекає.', emotion='tense')
], [close('whisper-listen')])

node('whisper-contact-warning-last', 'Не дальше', 'Не далі', [
    line('Холод уже в груди. Ещё ближе нельзя. Назад, к камышам.', 'Холод уже в грудях. Ще ближче не можна. Назад, до очерету.')
])
node('whisper-contact-retreated', 'Вода снова слышна', 'Воду знову чути', [
    line('Снова слышно воду. Не оборачиваться.', 'Знову чути воду. Не озиратися.')
])

existing = {n['id'] for n in episode['nodes']}
assert not existing.intersection(n['id'] for n in nodes), 'Contact branch already exists; do not overwrite author edits'
episode['nodes'].extend(nodes)
for n in episode['nodes']:
    if n['id'] == 'route-grove-warning-run':
        n['text'] = 'Стоило пойти к нему — он тоже стал ближе. Надо назад.'
        n['textUk'] = 'Варто було піти до нього — він теж став ближче. Треба назад.'
if episode.get('activeSceneId') == sid: episode['scene'] = copy.deepcopy(scene)

# The rest of the live episode, including all inspection points, remains identical.
reversed_episode = copy.deepcopy(episode)
reversed_episode['nodes'] = copy.deepcopy(before['episode']['nodes'])
reversed_episode['speakers'] = copy.deepcopy(before['episode']['speakers'])
next(s for s in reversed_episode['scenes'] if s['id'] == sid)['scene']['story']['dreadEncounter'] = copy.deepcopy(next(s for s in before['episode']['scenes'] if s['id'] == sid)['scene']['story']['dreadEncounter'])
reversed_episode['scene'] = copy.deepcopy(before['episode']['scene'])
assert reversed_episode == before['episode']
destination.write_text(json.dumps(after, ensure_ascii=False, indent=2) + '\n')
print(f'Prepared {len(nodes)} bilingual contact nodes; unchanged terrain, tokens, camera and other scenes.')
