"""Install the stove interaction in an exchange snapshot of the existing home."""
import copy
import json
import sys
from pathlib import Path

HUT = "scene-esteros-family-hut"
BASE = "assets/stories/backgrounds/esteros-home-v1/"
LIGHT = "home-light-stove"


def install(episode):
    room = next(r["scene"] for r in episode["scenes"] if r["id"] == HUT)
    delivery = next(q for q in episode["quests"] if q["id"] == "home-warm")
    assert delivery.get("dialogueId") == "home-wood-return" and not delivery.get("nextId")
    assert all(n["id"] != LIGHT for n in episode["nodes"])

    def action(kind, group, target, **settings):
        return dict(type=kind, sceneId=HUT, kind=group, id=target, **settings)

    delivery["nextId"] = LIGHT
    logs = []
    moves = []
    for i, (x, y, angle) in enumerate([(17.1, 35.1, -9), (17.7, 36.4, 9)], 1):
        log = dict(id=f"home-log-{i}", type="object", name=f"Полено {i}", nameUk=f"Поліно {i}",
                   x=x, y=y, rotation=angle, image=BASE+"split-log.png", size=65)
        room["tokens"].append(log)
        logs.append(action("reveal", "tokens", log["id"]))
        moves.append(action("move", "tokens", log["id"], points=[[x-1, y-3], [12.5, 30.0]],
                            durationMs=570, hide=True))
    room["tokens"].append(dict(id=LIGHT, name="Растопить печь", nameUk="Розпалити піч",
                               type="note", x=18.5, y=36.5, size=48, markerSize=26,
                               interactionRadiusScale=2, entryId=LIGHT, hideAfterInteraction=True))
    delivery.setdefault("actions", []).extend([*logs, action("reveal", "tokens", LIGHT)])
    room["layers"].append(dict(id="home-stove-light", name="Свет от печи", nameUk="Світло від печі",
                               image=BASE+"hut-lit-night.png", fit="cover", visible=False, opacity=1))
    story = room["story"]
    story.setdefault("decorations", []).append(dict(id="home-fire", kind="fire", name="Огонь в топке",
            nameUk="Вогонь у топці", x=12.4, y=30, size=66, duration=.92,
            lightOpacity=.48, opacity=.65, enabled=False))
    story["zones"].append(dict(id="home-fire-sound", name="Треск поленьев", nameUk="Тріск полін",
            x=12.4, y=30, sound="assets/stories/audio/fireplace.mp3", volume=.13,
            loop=True, spatial=True, radiusCells=17, attenuation=.8, enabled=False, markerVisible=False))
    ignite = [*moves, action("reveal","decorations","home-fire"),
              dict(type="wait",durationMs=320), action("reveal","layers","home-stove-light"),
              action("enable","zones","home-fire-sound")]
    previous = next(n for n in episode["nodes"] if n["id"]=="home-wood-return")
    episode["nodes"].append(dict(id=LIGHT, kind="dialogue", editorSceneId=HUT,
            x=previous["x"]+450, y=previous["y"], title="У огня", titleUk="Біля вогню",
            text="Схватилось. Ещё посижу тут, пока можно будет погреть и вторую ладонь.",
            textUk="Зайнялося. Ще посиджу тут, поки можна буде погріти й другу долоню.",
            speaker=previous["speaker"], emotion="weary", showPortrait=True,
            beforeWorldActions=ignite, afterEffect="home-stove-lit", links=[], slides=[]))
    episode["quests"].append(dict(id=LIGHT, title="Огонь в доме", titleUk="Вогонь у хаті",
            objective="Растопить печь принесёнными дровами.", objectiveUk="Розпалити піч принесеними дровами.",
            dialogueId=LIGHT, startSceneId=HUT, requiresQuestId=delivery["id"]))
    if episode.get("activeSceneId")==HUT:
        episode["scene"]=copy.deepcopy(room)


if __name__ == "__main__":
    src, dst = map(Path, sys.argv[1:])
    envelope=json.loads(src.read_text())
    install(envelope["episode"])
    dst.write_text(json.dumps(envelope,ensure_ascii=False,indent=2))
