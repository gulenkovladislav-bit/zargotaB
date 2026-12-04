"""Add the spoiled shell outcome; preserve all existing authored nodes and geometry."""
import copy,json,sys

def apply(source):
    out=copy.deepcopy(source);e=out['episode'];cfg=e['minigames']['shellCrack']
    cfg.setdefault('spoiledChance',20)
    cfg.setdefault('spoiledImage','assets/stories/esteros/shell-crack/open-spoiled.png')
    nodes={n['id']:n for n in e['nodes']}
    for encounter in cfg['encounters']:
        prefix=encounter['startNodeId'].removesuffix('-work')
        flag=encounter.get('successFlag','shell-'+encounter['startNodeId'])+'-spoiled'
        encounter.setdefault('spoiledNodeId',prefix+'-spoiled')
        encounter.setdefault('spoiledRepeatNodeId',prefix+'-spoiled-repeat')
        original=nodes[encounter['startNodeId']]
        for node_id,ru,uk,dy in [
            (encounter['spoiledNodeId'],'Снаружи целая… А внутри одна гниль. Даже эту малость не донесу домой.','Зовні ціла… А всередині сама гниль. Навіть цієї дещиці не донесу додому.',420),
            (encounter['spoiledRepeatNodeId'],'Нет. Здесь уже нечего брать.','Ні. Тут уже нічого брати.',640),
        ]:
            if node_id not in nodes:
                n={k:copy.deepcopy(original[k]) for k in ['speaker','showPortrait','portraitOverride','textSpeed','imageMotion','branchOverride','editorSceneId','x','y'] if k in original}
                n.update(id=node_id,kind='dialogue',title='Испорченная ракушка',titleUk='Зіпсована мушля',text=ru,textUk=uk,emotion='sad',links=[])
                n['y']=n.get('y',0)+dy;e['nodes'].append(n);nodes[node_id]=n
        find=nodes.get(prefix+'-find')
        if find and not any(r.get('requires')==flag for r in find.get('repeatRoutes',[])):
            find.setdefault('repeatRoutes',[]).insert(0,dict(requires=flag,to=encounter['spoiledRepeatNodeId']))
    assert source['episode']['scenes']==e['scenes']
    assert source['episode']['quests']==e['quests']
    assert source['episode']['storyItems']==e['storyItems']
    return out

if __name__=='__main__':
    src,dst=sys.argv[1:];out=apply(json.load(open(src)))
    open(dst,'w').write(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
