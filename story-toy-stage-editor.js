(function(w){
  'use strict';
  const HUT='scene-esteros-family-hut', CHOICE='test-straw-story-choice';
  const t=(ru,uk)=>w.ZargotaI18n?.getLocale()==='uk'?uk:ru;
  function prepare(project,hope,mode){
    const data=JSON.parse(JSON.stringify(project));
    const hut=(data.scenes||[]).find(s=>s.id===HUT);
    if(!hut)throw Error('Esteros family hut is required');
    const result=w.ZargotaToyStageCore.result({esterosResolve:{hope}},data.presentation?.esterosResolve);
    const saved=data.minigames?.strawStory;
    const connected=saved?.enabled&&['entryNodeId','choiceNodeId','knightNodeId','wizardNodeId'].every(key=>data.nodes.some(n=>n.id===saved[key]));
    const config=connected?saved:{enabled:true,choiceNodeId:CHOICE,knightNodeId:'test-straw-story-knight',wizardNodeId:'test-straw-story-wizard'};
    data.minigames=Object.assign({},data.minigames,{strawStory:config});
    if(!connected){
    data.nodes=data.nodes.filter(n=>![CHOICE,config.knightNodeId,config.wizardNodeId].includes(n.id));
    data.nodes.push({id:CHOICE,kind:'choice',title:'Выбрать фигурку',titleUk:'Обрати фігурку',text:'',textUk:'',speaker:'esteros-child-thoughts',emotion:'weary',showPortrait:true,editorSceneId:HUT,image:'assets/stories/closeups/esteros-home-drama-v1/mothers-table-fantasy-v2.png',imageMotion:'none',links:[
      {id:'take-knight',label:'Взять рыцаря',labelUk:'Взяти лицаря',to:config.knightNodeId},
      {id:'take-wizard',label:'Взять волшебника',labelUk:'Взяти чарівника',to:config.wizardNodeId}
    ]});
    [config.knightNodeId,config.wizardNodeId].forEach(id=>data.nodes.push({id,kind:'dialogue',text:'',textUk:'',links:[],editorSceneId:HUT}));
    }
    data.intro=Object.assign({},data.intro,{enabled:false});
    const boardId=config[result.role+'BoardNodeId'];
    data.testLocation=true;data.testDialogueId=connected&&mode==='conversation'?config.entryNodeId:connected&&mode==='board'&&boardId?boardId:config.choiceNodeId;data.startSceneId=HUT;data.activeSceneId=HUT;data.scene=hut.scene;
    data.testToyStage=true;
    const bedside=data.nodes.find(n=>n.id===data.minigames?.familyMeal?.emptyCompletionNodeId);
    const arrival=bedside?.beforeWorldActions?.find(a=>a.type==='move'&&a.kind==='tokens'&&a.id===data.heroTokenId)?.points?.slice(-1)[0];
    if(arrival){hut.scene.story=Object.assign({},hut.scene.story,{spawnX:arrival[0],spawnY:arrival[1]});}
    data.initialQuestId='';
    const state=w.ZargotaStoryRules.createState(data);
    state.quests=state.quests||{active:'',done:[]};state.quests.active='';
    state.esterosResolve={hope:result.hope,events:{}};
    if(mode==='board'&&boardId)state.toyRoleReady=config.choiceNodeId+':'+result.hope;
    state.flags=Object.assign({},state.flags,{'home-stove-lit':true,'home-meal-finished':true});
    data.testPreparedState=state;
    return data;
  }
  function edit(project,save,host){
    const el=(tag,text)=>{const n=document.createElement(tag);n.textContent=text;host.append(n);return n;};
    el('h3',t('Игра у маминой постели','Гра біля маминої постелі'));
    el('p',t('Первая сцена — поляна. Два действия за ход, уходящие жители и противник. Рыцарь доступен только при надежде 6/6.','Перша сцена — галявина. Дві дії за хід, мешканці, що відступають, і супротивник. Лицар доступний лише за надії 6/6.'));
    if(!(project.scenes||[]).some(s=>s.id===HUT)){el('p',t('Откройте эпизод Эстероса с семейной избой.','Відкрийте епізод Естероса з родинною хатою.'));return;}
    const label=el('label',''),range=document.createElement('input');range.type='range';range.min='0';range.max='6';range.step='1';range.value='2';range.setAttribute('aria-label',t('Надежда для теста','Надія для тесту'));label.append(range);
    const value=el('p','');value.setAttribute('aria-live','polite');
    function draw(){value.textContent=t('Надежда: ','Надія: ')+range.value+'/6 · '+t('Фатализм: ','Фаталізм: ')+(6-Number(range.value))+'/6';}
    range.oninput=draw;draw();
    const preview=el('button',t('▶ Разговор с мамой и игра','▶ Розмова з мамою та гра'));preview.type='button';
    preview.onclick=()=>w.ZargotaStoryPlayer.startTest(prepare(project,Number(range.value),'conversation'),()=>preview.focus());
    const choice=el('button',t('Сразу к выбору фигурки','Одразу до вибору фігурки'));choice.type='button';
    choice.onclick=()=>w.ZargotaStoryPlayer.startTest(prepare(project,Number(range.value),'choice'),()=>choice.focus());
    const full=el('button',t('Проверить надежду 6/6','Перевірити надію 6/6'));full.type='button';full.onclick=()=>{range.value='6';draw();preview.click();};
    if(project.minigames?.strawStory?.knightBoardNodeId){const board=el('button',t('Сразу на поляну','Одразу на галявину'));board.type='button';board.onclick=()=>w.ZargotaStoryPlayer.startTest(prepare(project,Number(range.value),'board'),()=>board.focus());}
    el('p',t('Тест не меняет прохождение. В эпизоде разговор начинается у мамы после ужина. Здесь доступна первая сцена; деревня и финальный выпад будут следующими.','Тест не змінює проходження. В епізоді розмова починається біля мами після вечері. Тут доступна перша сцена; село й фінальний випад будуть наступними.'));
  }
  w.ZargotaToyStageEditor={prepare,edit};
  w.ZargotaMinigames?.register({id:'strawStory',name:'Игра с мамой',nameUk:'Гра з мамою',description:'Поляна на мешковине. Два действия, жители и соломенные фигурки.',descriptionUk:'Галявина на мішковині. Дві дії, мешканці й солом’яні фігурки.',edit});
})(window);
