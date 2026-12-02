#!/usr/bin/env python3
"""Patch a fresh editor exchange without replacing existing scenes or prose."""
import copy
import json
import sys
from pathlib import Path

HUT = 'scene-esteros-family-hut'


def install(e):
    nodes = {n['id']: n for n in e['nodes']}
    quests = {q['id']: q for q in e['quests']}
    checkpoint = dict(sceneIds=[
        'scene-esteros-gnilushino', 'scene-esteros-village-well',
        'scene-esteros-village-outskirts', 'scene-esteros-home-yard-day',
        HUT, 'scene-esteros-home-yard-evening', 'scene-esteros-home-rear'],
        questId='home-arrive', supersedes=['food-search', 'food-return', 'route-meet-friend'])
    e['questCheckpoints'] = [q for q in e.get('questCheckpoints', []) if q.get('questId') != 'home-arrive'] + [checkpoint]
    for qid, flag in [('home-arrive', 'home-entered'), ('home-warm', 'home-wood-delivered'), ('home-light-stove', 'home-stove-lit')]:
        quests[qid]['recoveryFlag'] = flag
    quests['home-light-stove']['nextId'] = 'home-family-meal'
    meal_quest = dict(id='home-family-meal', title='Три миски', titleUk='Три миски',
        objective='Оставить припасы на столе для отца. Разделить будущий ужин на троих.',
        objectiveUk='Залишити припаси на столі для батька. Поділити майбутню вечерю на трьох.',
        dialogueIds=['home-meal-set', 'home-meal-repeat', 'home-meal-empty-done', 'home-meal-empty-repeat'], requiresQuestId='home-light-stove',
        recoveryFlag='home-meal-finished', flag='home-meal-finished')
    e['quests'] = [q for q in e['quests'] if q['id'] != meal_quest['id']] + [meal_quest]
    e.setdefault('minigames', {})['familyMeal'] = dict(enabled=True, id='home-evening-meal',
        startNodeId='home-meal-divide', successNodeId='home-meal-set',
        emptyNodeId='home-meal-empty', repeatNodeId='home-meal-repeat',
        emptyResultNodeId='home-meal-empty-done', emptyRepeatNodeId='home-meal-empty-repeat', emptyFlag='home-meal-empty-finished',
        requiresFlag='home-stove-lit', finishedFlag='home-meal-prepared', shares=6,
        ingredientIds=['esteros-food-roots', 'esteros-food-eggs', 'esteros-food-mussel',
                       'esteros-food-worms', 'esteros-martyuk-berries'])
    def link(id, to, ru, uk):
        return dict(id=id, to=to, label=ru, labelUk=uk)

    meal = nodes['home-meal']
    meal['links'] = [link('home-meal-begin', 'home-meal-divide', 'Разложить припасы', 'Розкласти припаси')]
    meal['repeatRoutes'] = [dict(requires='home-meal-prepared', to='home-meal-repeat'),
                            dict(requires='home-meal-empty-finished', to='home-meal-empty-repeat')]
    # Existing author pages remain intact; the new interaction follows them.
    def node(id, title, title_uk, ru, uk, emotion='weary', **extra):
        result = dict(id=id, kind='dialogue', editorSceneId=HUT,
            x=meal['x']+620, y=meal['y']+len(added)*270,
            title=title, titleUk=title_uk, text=ru, textUk=uk,
            speaker=meal['speaker'], emotion=emotion, showPortrait=True,
            textSpeed=43, textAnimation='typewriter', branchOverride=True, links=[], slides=[])
        result.update(extra)
        added.append(result)
        return result

    added = []
    node('home-meal-divide', 'Разделить ужин', 'Поділити вечерю',
         'Отец освобождает место на столе. Теперь можно выложить то, что я принёс.',
         'Батько звільняє місце на столі. Тепер можна викласти те, що я приніс.')
    prepared = node('home-meal-set', 'Оставить отцу', 'Залишити батькові',
         'Оставляю припасы возле мисок. Показываю отцу, сколько кому отложить, когда будет готово.',
         'Залишаю припаси біля мисок. Показую батькові, скільки кому відкласти, коли буде готово.',
         afterEffect='home-meal-finished')
    prepared['slides'] = [dict(text='Отец кивает и придвигает к себе припасы. Я убираю руки со стола. Пусть теперь он.',
         textUk='Батько киває й підсуває до себе припаси. Я прибираю руки зі столу. Нехай тепер він.',
         speaker=meal['speaker'], emotion='weary', showPortrait=True)]
    node('home-meal-repeat', 'У стола', 'Біля столу',
         'Отец занят ужином. Миски стоят там, где я их оставил.',
         'Батько порається з вечерею. Миски стоять там, де я їх залишив.', 'thinking', afterEffect='home-meal-finished')
    node('home-meal-empty', 'Пустые руки', 'Порожні руки',
         'Перебираю сумку. Положить в миски пока нечего. Вдруг я что-то не проверил?',
         'Перебираю сумку. Покласти в миски поки нічого. Раптом я щось не перевірив?',
         links=[link('home-meal-check-bag', 'home-meal-check', 'Ещё проверить припасы', 'Ще перевірити припаси'),
                link('home-meal-no-food', 'home-meal-empty-done', 'Оставить пустые миски', 'Залишити порожні миски')])
    node('home-meal-check', 'В сумке', 'У сумці',
         'Отодвигаю миски, чтобы не мешали. Ещё раз загляну в сумку.',
         'Відсуваю миски, щоб не заважали. Ще раз зазирну до сумки.')
    node('home-meal-empty-done', 'Пустой стол', 'Порожній стіл',
         'Оставляю миски пустыми. Отец смотрит на стол, потом на меня. Я отвожу глаза.',
         'Залишаю миски порожніми. Батько дивиться на стіл, потім на мене. Я відводжу очі.',
         afterEffect='home-meal-finished')
    node('home-meal-empty-repeat', 'Пустые миски', 'Порожні миски',
         'Три пустые миски. Отворачиваюсь от стола.',
         'Три порожні миски. Відвертаюся від столу.', afterEffect='home-meal-finished')
    ids = {n['id'] for n in added}
    e['nodes'] = [n for n in e['nodes'] if n['id'] not in ids] + added


if __name__ == '__main__':
    src, dst = map(Path, sys.argv[1:])
    wrapper = json.loads(src.read_text())
    install(wrapper['episode'])
    dst.write_text(json.dumps(wrapper, ensure_ascii=False, indent=2))
