(function(w){
  'use strict';
  var root=null,data=null,state=null,scene=null,onExit=null,timer=0,transition=0,frame=0,audio=null,sound=false,textIndex=0,fullText='',current=null,returnFocus=null,environment=null,initialData=null,conversationEntryId='';
  var sequenceBusy=false,questActionStop=null,questAudio=null,gameCursor=null,cursorSettings=null,cursorTokens=[];
  var cameraEventStop=null,cameraReturn=false,dreadEncounter=null,dreadZoom=1,dreadBurstStop=null;
  var sceneFadeStop=null,tokenAmbush=null,reedsInjury=null,movementDestination=null;
  var cardGameStop=null,objectLift=null;
  var resolveStop=null;
  var toyRevealStop=null;
  var toyTalkStop=null,toyEndingMusic=null;
  function finishToyEpisode(){
    stopToyReveal();stopToyTalk();toyEndingMusic?.fade(1800);musicMixer?.stop(4000);
    current=null;state.nodeId=null;sequenceBusy=true;state.completed=true;
    root.querySelector('.zg-story-dialogue').hidden=true;root.classList.remove('in-dialogue');
    w.ZargotaStoryIntro?.playEnding(data,root,function(){toyEndingMusic?.stop();toyEndingMusic=null;});
  }
  function stopToyTalk(){if(toyTalkStop){toyTalkStop();toyTalkStop=null;}}
  function toyLinkRole(project,nodeId,link){
    var config=project.minigames&&project.minigames.strawStory;
    if(!config?.enabled||nodeId!==config.choiceNodeId)return '';
    return link.to===config.knightNodeId?'knight':link.to===config.wizardNodeId?'wizard':'';
  }
  function stopToyReveal(){if(toyRevealStop){toyRevealStop();toyRevealStop=null;}root?.classList.remove('is-toy-role-screen');}
  function mountToyRoleReveal(host){
    var config=data.minigames&&data.minigames.strawStory;
    if(!config?.enabled||current?.id!==config.choiceNodeId||!w.ZargotaToyStage||!w.ZargotaToyStageCore)return;
    stopToyReveal();
    var page=current,run=state,result=w.ZargotaToyStageCore.result(run,data.presentation?.esterosResolve);
    var answers=Array.from(host.querySelectorAll('[data-toy-role]')).map(function(button){return {role:button.dataset.toyRole,button:button};});
    if(answers.length!==2)return;
    root.classList.add('is-toy-role-screen');
    host.closest('.zg-story-dialogue-body')?.scrollTo?.(0,0);
    w.ZargotaToyEpilogue?.decorateRoles(answers,uk()?'uk':'ru');
    var settled=run.toyRoleReady===config.choiceNodeId+':'+result.hope;sequenceBusy=true;
    toyRevealStop=w.ZargotaToyStage.playTally({parent:root,answers:answers,result:result,settled:settled,lang:uk()?'uk':'ru',sound:sound,onReady:function(){
      if(state!==run||current!==page)return;
      answers.forEach(function(a){if(a.button.classList.contains('has-role-art')&&!a.button.hidden){a.button.removeAttribute('aria-hidden');a.button.setAttribute('aria-disabled',String(a.button.disabled));}});
      run.toyRoleReady=config.choiceNodeId+':'+result.hope;sequenceBusy=false;
      answers.find(a=>!a.button.disabled)?.button.focus({preventScroll:true});
    }});
  }
  function startToyBoard(id){
    var config=data.minigames&&data.minigames.strawStory;
    var knightBoard=config?.knightBoardNodeId||config?.knightNodeId,wizardBoard=config?.wizardBoardNodeId||config?.wizardNodeId;
    if(!config?.enabled||![knightBoard,wizardBoard].includes(id)||!w.ZargotaToyStage||!w.ZargotaToyStageCore)return false;
    var result=w.ZargotaToyStageCore.result(state,data.presentation?.esterosResolve);
    var role=id===knightBoard?'knight':'wizard';
    if(role!==result.role||state.toyRoleReady!==config.choiceNodeId+':'+result.hope){startDialogue(config.choiceNodeId);return true;}
    stopToyReveal();stopToyTalk();clearInterval(timer);clearTimeout(transition);timer=transition=0;
    if(slidePlayback){slidePlayback.cancel();slidePlayback=null;}
    cancelAnimationFrame(frame);frame=0;settleWalk();showInspection(null);
    sequenceBusy=true;current=null;state.nodeId=id;
    root.querySelector('.zg-story-dialogue').hidden=true;root.classList.remove('in-dialogue');
    if(musicMixer)musicMixer.setSound(false);
    var restore=function(){if(musicMixer)musicMixer.setSound(sound);};
    var boardStop=(w.ZargotaToyCampaign?.open||w.ZargotaToyStage.openBoard)({parent:root,project:data,finaleFilm:true,startIndex:data.testLocation&&data.testToyEntry?4:0,finaleTestEntry:data.testLocation?data.testToyEntry:null,resumeCheckpoint:data.testLocation&&data.testToyEntry?null:state.toyCampaignCheckpoint||null,onCampaignCheckpoint:function(checkpoint){state.toyCampaignCheckpoint=checkpoint;},openingDialogueId:'home-toy-meadow-inplay-wizard',character:state.character,dialogueFlags:state.flags,role:role,lang:uk()?'uk':'ru',sound:sound,onSoundChange:function(enabled){sound=enabled;if(environment)environment.setSound(enabled);if(questAudio)questAudio.setSound(enabled);var mute=root.querySelector('.zg-play-settings button:nth-child(2)');if(mute){mute.textContent=enabled?t('♪ Звук: вкл','♪ Звук: увімк'):t('♪ Звук: выкл','♪ Звук: вимк');mute.setAttribute('aria-pressed',String(enabled));}},onClose:function(){
      var stop=cardGameStop;cardGameStop=null;if(stop)stop();sequenceBusy=false;
      startDialogue(config.choiceNodeId);
    },onComplete:function(receipt){
      var stop=cardGameStop;cardGameStop=null;if(stop)stop();sequenceBusy=false;
      if(receipt.campaignComplete){state.toyCampaignResult=clone(receipt);state.flags=state.flags||{};state.flags['home-toy-game-finished']=true;
        if(receipt.state?.finaleComplete){
          state.nodeId=null;current=null;sequenceBusy=false;
          musicMixer?.setSound(false);environment?.setSound(false);questAudio?.setSound(false);
          toyEndingMusic=receipt.finaleMusic||null;
          var first=w.ZargotaToyEpilogue?.prepare(data,role);
          if(first)startDialogue(first);else finishToyEpisode();
        }else endDialogue();return;}
      var key=receipt.outcome?.knightFallen?'overrun':receipt.outcome?.remaining>0?'unfinished':receipt.saved===3?'all':receipt.saved>0?'some':'none';
      state.toyMeadowResult=clone(receipt);
      state.flags=state.flags||{};state.flags['home-toy-meadow-finished']=true;
      var target=config.completionNodeIds?.[key];
      if(target&&(data.nodes||[]).some(function(n){return n.id===target;}))startDialogue(target);else endDialogue();
    }});
    cardGameStop=function(){boardStop();restore();};
    return true;
  }
  var imageSecretsStop=null;
  var liveTextSave=null,liveTextEnabled=false,liveTextEdit=null,liveTextPages=new WeakMap();
  function textTarget(project,id,index){var node=(project.nodes||[]).find(function(n){return n.id===id;});return node&&(index===0?node:(node.slides||[])[index-1]);}
  function finishTextEdit(cancelled){
    if(!liveTextEdit)return true;
    var edit=liveTextEdit,line=root.querySelector('.zg-story-line'),value=line.innerText;
    if(!cancelled&&value!==edit.original){
      var saved=false;try{saved=liveTextSave({nodeId:edit.id,pageIndex:edit.index,field:edit.field,expected:edit.expected,value:value});}catch(error){console.error('Dialogue edit could not be saved',error);}
      if(saved){
        [data,initialData].forEach(function(project){var target=textTarget(project,edit.id,edit.index);if(target)target[edit.field]=value;});
        edit.page[edit.field]=value;
        readingHistory.forEach(function(entry){var meta=liveTextPages.get(entry.page);if(meta&&meta.id===edit.id&&meta.index===edit.index)entry.page[edit.field]=value;});
      }else{
        hint(t('Реплика не сохранена. Набранный текст оставлен в поле: скопируйте его перед обновлением страницы. Возможно, реплика изменилась в редакторе или хранилище заполнено.','Репліку не збережено. Набраний текст залишено в полі: скопіюйте його перед оновленням сторінки. Можливо, репліка змінилася в редакторі або сховище заповнене.'));
        edit.failed=true;line.setAttribute('aria-invalid','true');
        return false;
      }
    }
    liveTextEdit=null;line.contentEditable='false';line.removeAttribute('role');line.removeAttribute('aria-multiline');line.removeAttribute('aria-invalid');if(edit.failed)hint('');
    if(current===edit.page){fullText=w.ZargotaCardEconomy?w.ZargotaCardEconomy.format(local(current,'text'),data,state):local(current,'text');line.textContent=fullText;reveal();}
    return true;
  }
  function beginTextEdit(){
    if(!liveTextEnabled||!liveTextSave||!current||current.bookReading||sequenceBusy||liveTextEdit)return false;
    var meta=liveTextPages.get(current);if(!meta)return false;
    var target=textTarget(data,meta.id,meta.index);if(!target)return false;
    clearInterval(timer);timer=0;if(slidePlayback)slidePlayback.pause();
    var line=root.querySelector('.zg-story-line'),field=uk()?'textUk':'text';
    liveTextEdit={id:meta.id,index:meta.index,page:current,field:field,expected:target[field],original:local(current,'text')};
    line.textContent=liveTextEdit.original;line.contentEditable='plaintext-only';line.setAttribute('role','textbox');line.setAttribute('aria-multiline','true');
    root.querySelector('.zg-story-dialogue').classList.remove('speaking');line.style.animation='none';line.focus();
    return true;
  }
  function mountTextEditing(settings,enabled){
    root.classList.toggle('can-edit-dialogue',!!(enabled&&liveTextSave&&liveTextEnabled));
    if(!enabled||!liveTextSave)return;
    var label=element('label','zg-live-text-setting'),check=element('input');check.type='checkbox';check.checked=liveTextEnabled;check.dataset.editDialogue='';
    label.append(check,document.createTextNode(t('Редактировать реплики','Редагувати репліки')));
    var note=element('small','',t('Нажмите на текст. Сохранение: клик вне текста или Ctrl/⌘+Enter. Escape — отмена. Правки сохраняются в эпизоде на текущем языке.','Натисніть на текст. Збереження: клік поза текстом або Ctrl/⌘+Enter. Escape — скасування. Зміни зберігаються в епізоді поточною мовою.'));
    check.onchange=function(){if(!finishTextEdit(false)){check.checked=liveTextEnabled;return;}liveTextEnabled=check.checked;root.classList.toggle('can-edit-dialogue',liveTextEnabled);if(current){mountLivePageTools(root.querySelector('.zg-story-dialogue'));if(!timer&&(!slidePlayback||slidePlayback.complete()))renderAnswers();}};settings.append(label,note);
    root.classList.toggle('can-edit-dialogue',liveTextEnabled);
  }
  function finishNode(done,selectedLink){
    if(cardGameStop)return;
    var nodeId=current&&current.id,firstVisitId=(scene.story||{}).firstVisitDialogueId;
    var next=done;done=function(){
      if(selectedLink?.dreadAction)dreadEncounter?.act(selectedLink.dreadAction);
      if(selectedLink?.resumeWagon)setWagonStopped(false);
      if(nodeId&&nodeId===firstVisitId){
        state.completedFirstVisitDialogues=state.completedFirstVisitDialogues||{};
        state.completedFirstVisitDialogues[nodeId]=true;
      }
      var resolveConfig=data.presentation&&data.presentation.esterosResolve;
      var events=[(data.nodes||[]).find(function(n){return n.id===nodeId;})?.resolveEvent,selectedLink&&selectedLink.resolveEvent];
      function advanceResolve(){
        if(!events.length){next();return;}
        var event=events.shift();
        var outcome=w.ZargotaEsterosResolveCore?.apply(state,resolveConfig,event);
        if(outcome&&outcome.changed&&w.ZargotaEsterosResolve){
          sequenceBusy=true;root.querySelector('.zg-story-dialogue').hidden=true;root.classList.remove('in-dialogue');
          resolveStop=w.ZargotaEsterosResolve.play(root,outcome,resolveConfig,sound,function(){resolveStop=null;sequenceBusy=false;advanceResolve();});
        }else advanceResolve();
      }
      advanceResolve();
    };
    finishNodeActions(function(){
      if(!w.ZargotaCardGame||!w.ZargotaCardGame.match(data,nodeId)){done();return;}
      var cardConfig=w.ZargotaCardGame.config(data,nodeId);if(cardConfig.finishedFlag&&state.flags[cardConfig.finishedFlag]){done();return;}var cardProject=Object.assign({},data,{scene:scene,minigames:Object.assign({},data.minigames,{towerClaw:cardConfig}),speakers:Object.assign({},data.speakers)}),wallet=null;if(cardConfig.realMoney){wallet=w.ZargotaCardEconomy?.begin(cardProject,state);if(!wallet){hint(t('Нужна медь. Разменяйте серебро на улице.','Потрібна мідь. Розміняйте срібло на вулиці.'));done();return;}}
      sequenceBusy=true;
      if(w.ZargotaStoryActors&&data.playerSpeakerId)cardProject.speakers[data.playerSpeakerId]=w.ZargotaStoryActors.portrait(data,{speaker:data.playerSpeakerId},state.character)||cardProject.speakers[data.playerSpeakerId];
      state.cardStoryMemory=state.cardStoryMemory||{};
      var storyMemory=state.cardStoryMemory;if(cardConfig.tableId){state.cardTableStoryMemory=state.cardTableStoryMemory||{};storyMemory=state.cardTableStoryMemory['table:'+cardConfig.tableId]||(state.cardTableStoryMemory['table:'+cardConfig.tableId]={});}
      try{cardGameStop=w.ZargotaCardGame.open(cardProject,Object.assign({},cardConfig,{music:musicMixer,onSoundChange:function(enabled){sound=enabled;if(musicMixer)musicMixer.setSound(enabled);if(environment)environment.setSound(enabled);if(questAudio)questAudio.setSound(enabled);var mute=root.querySelector('.zg-play-settings button:nth-child(2)');if(mute){mute.textContent=enabled?t('♪ Звук: вкл','♪ Звук: увімк'):t('♪ Звук: выкл','♪ Звук: вимк');mute.setAttribute('aria-pressed',String(enabled));}},textEditing:{available:function(){return !!liveTextSave;},setEnabled:function(enabled){liveTextEnabled=!!enabled;var check=root.querySelector('[data-edit-dialogue]');if(check)check.checked=liveTextEnabled;root.classList.toggle('can-edit-dialogue',liveTextEnabled);},enabled:function(){return !!(liveTextEnabled&&liveTextSave);},save:function(edit){if(!liveTextSave||!liveTextSave(edit))return false;[data,initialData].forEach(function(p){if(edit.operation){w.ZargotaLivePageEditor.apply(p,edit);return;}var target=edit.linkId!=null||edit.linkIndex!=null?(p.nodes||[]).find(function(n){return n.id===edit.nodeId;})?.links?.find(function(l,i){return edit.linkId!=null?l.id===edit.linkId:i===edit.linkIndex;}):edit.cardReplySource?w.ZargotaCardEvents?.replyTarget(p,edit.cardReplySource):textTarget(p,edit.nodeId,edit.pageIndex);if(edit.cardReplySource&&edit.pageIndex>0)target=target?.slides?.[edit.pageIndex-1];if(target)target[edit.field]=edit.value;});return true;}},character:state.character,soundEnabled:sound,storyMemory:storyMemory,wallet:wallet,stacks:wallet?wallet.stacks:cardConfig.stacks,guestBalance:w.ZargotaCardEconomy?.walletMemory?.(state,cardConfig)?.players?.[cardConfig.guestSpeakerId]||0}),function(result){
        cardGameStop=null;sequenceBusy=false;
        if(cardConfig.finishedFlag)state.flags[cardConfig.finishedFlag]=true;
        state.minigames=state.minigames||{};
        if(cardConfig.tableId){state.minigames['towerClaw:'+cardConfig.tableId]=result;}else{
          state.minigames.towerClaw=result;
          state.flags.cardGameWon=result.status==='completed'&&result.won;
          state.flags.cardGamePlayed=result.status==='completed';
        }
        done();
      });}catch(error){if(wallet)wallet.finish(null,[data.playerSpeakerId,...(cardConfig.opponents||[])]);sequenceBusy=false;cardGameStop=null;console.error('Card game failed to open',error);hint(t('Не удалось открыть карты. Медь возвращена в сумку.','Не вдалося відкрити карти. Мідь повернуто до сумки.'));done();}
    });
  }
  function resolveInteraction(interaction){
    if(!interaction)return interaction;
    var entry=(data.nodes||[]).find(function(n){return n.id===(interaction.main?data.entryId:interaction.entryId);});
    var route=entry?.repeatRoutes?.find(function(r){return state.flags[r.requires]&&(data.nodes||[]).some(function(n){return n.id===r.to;});});if(route)return Object.assign({},interaction,{main:false,entryId:route.to,markerVisible:false});
    var completed=entry&&state.completedDialogues&&state.completedDialogues[entry.id];
    if(entry?.replayMode==='once'){
      // Older builds marked the conversation complete when the book was put down early.
      const finished = isLecture(entry) ? state.bookChoices?.[entry.id]?.finished : completed;
      if(finished)return null;
    }
    if(completed&&entry.replayMode==='alternate')return entry.repeatId&&(data.nodes||[]).some(function(n){return n.id===entry.repeatId;})?Object.assign({},interaction,{main:false,entryId:entry.repeatId,markerVisible:false}):null;
    if(entry&&w.ZargotaStorySideQuests){var routed=w.ZargotaStorySideQuests.route(data,state,entry.id);if(routed!==entry.id)return Object.assign({},interaction,{main:false,entryId:routed,markerVisible:!w.ZargotaStorySideQuests.list(data).some(function(q){return q.repeatNodeId===routed;})});}
    if(entry&&entry.repeatWhen&&state.flags[entry.repeatWhen]&&entry.repeatId&&(data.nodes||[]).some(function(n){return n.id===entry.repeatId;}))return Object.assign({},interaction,{main:false,entryId:entry.repeatId,markerVisible:false});
    return completed?Object.assign({},interaction,{markerVisible:false}):interaction;
  }
  function renderSideQuests(){if(!root||!state||!w.ZargotaStorySideQuests)return;var host=root.querySelector('[data-side-quests]');if(!host){host=element('div','zg-story-side-quests');host.dataset.sideQuests='';root.querySelector('.zg-story-quest').appendChild(host);}w.ZargotaStorySideQuests.render(data,state,host);}
  function completeConversation(){
    if(!conversationEntryId)return;
    state.completedDialogues=state.completedDialogues||{};
    state.completedDialogues[conversationEntryId]=true;
    conversationEntryId='';
  }
  function forwardTravelStep(){return Math.max(Number.isFinite(state?.forwardTravelStep)?state.forwardTravelStep:-1,(data.presentation?.forwardTravelChain||[]).indexOf(state?.sceneId));}
  function forwardTravelAllowed(id){
    var chain=data.presentation?.forwardTravelChain||[],step=forwardTravelStep(),target=chain.indexOf(id);
    if(step>=1&&target>=0&&target<step)return false;
    var configured=(data.scenes||[]).find(function(r){return r.id===state.sceneId;})?.scene?.story?.forwardOnlyTargets;
    return !Array.isArray(configured)||configured.includes(id);
  }
  function syncZoneMarker(mark,zone){
    mark.hidden=!!(zone.sceneId&&!forwardTravelAllowed(zone.sceneId)||zone.requires&&!state.flags[zone.requires]||zone.unless&&state.flags[zone.unless]||state.consumed?.[state.sceneId+':'+zone.id]);
  }
  function traceDoorway(mark,points){
    if(!Array.isArray(points)||points.length<3||!points.every(p=>Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1])))return false;
    const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
    const left=Math.min(...xs),top=Math.min(...ys),width=Math.max(...xs)-left,height=Math.max(...ys)-top;
    if(width<=0||height<=0)return false;
    const localPoints=points.map(([x,y])=>[(x-left)*100/width,(y-top)*100/height]);
    mark.classList.add('is-doorway');
    Object.assign(mark.style,{
      left:(left+width/2)+'%',top:(top+height/2)+'%',width:width+'%',height:height+'%',
      clipPath:'polygon('+localPoints.map(([x,y])=>x+'% '+y+'%').join(',')+')'
    });
    // Keyboard focus follows the door's silhouette inside the clipped button.
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 100 100');
    svg.setAttribute('preserveAspectRatio','none');
    svg.setAttribute('aria-hidden','true');
    const edge=document.createElementNS(svg.namespaceURI,'polygon');
    edge.setAttribute('points',localPoints.map(p=>p.join(',')).join(' '));
    edge.setAttribute('vector-effect','non-scaling-stroke');
    svg.append(edge);mark.append(svg);
    return true;
  }
  function renderZoneMarker(z,world){
    if(z.occlusion||z.blocked||z.enabled===false||z.spatial)return;
    if(z.markerVisible!==true&&!(z.sceneId&&z.doorwayOutline))return;
    const mark=button('',function(e){
      e.stopPropagation();
      if(current||(mark.classList.contains('is-doorway')&&(sequenceBusy||sceneFadeStop)))return;
      approachWithPath(z,function(){fireZones(z.id);});
    },'zg-story-zone-marker');
    mark.dataset.zoneId=z.id;
    mark.setAttribute('aria-label',local(z,'name')||z.id);
    syncZoneMarker(mark,z);
    if(!(z.sceneId&&traceDoorway(mark,z.doorwayOutline))){
      if(z.markerVisible!==true)return;
      mark.textContent=z.marker||'↗';
      if(z.marker==='!')mark.classList.add('is-attention');
      if(z.size!=null){
        const markerSize=Math.max(12,Math.min(160,Number(z.size)||38));
        mark.style.width=mark.style.height=markerSize+'px';
        mark.style.fontSize=Math.max(10,markerSize*.55)+'px';
        mark.style.padding='0';
      }
      if(z.sceneId)mark.classList.add('is-travel');
      if(z.image){
        mark.classList.add('has-marker-image');
        const art=element('img');
        art.src=z.image;art.alt='';
        art.style.cssText='width:100%;height:100%;object-fit:contain;pointer-events:none';
        art.onerror=function(){mark.classList.remove('is-travel');mark.textContent='↗';};
        mark.replaceChildren(art);
      }
      if(!z.sceneId)mark.title=local(z,'name')||z.id;
      mark.style.left=z.x+'%';mark.style.top=z.y+'%';
    }
    world.appendChild(mark);
  }
  function tokenUnlocked(token){
    if(token.type==='note' && token.entryId && state.completedDialogues?.[token.entryId] &&
      !token.pickup && !token.sceneId && !token.inspectImage && !token.sound &&
      !resolveInteraction({entryId:token.entryId}))return false;
    return !(token.requiresCompletedDialogues||[]).some(function(id){return !state.completedDialogues?.[id];})&&!(token.unlessFlag&&state.flags?.[token.unlessFlag]);
  }
  function syncDeskInspections(world){
    if(state.sceneId!=='scene-linin-lecture-desk')return;
    for(const look of cursorTokens){
      if(look.type!=='note'||!look.entryId)continue;
      const entry=data.nodes.find(node=>node.id===look.entryId);
      const sourceId=entry?.objectInspection?.tokenId;
      if(!sourceId)continue;
      const source=world.querySelector('[data-token-id="'+CSS.escape(sourceId)+'"]');
      const marker=world.querySelector('[data-token-id="'+CSS.escape(look.id)+'"]');
      if(!source||!marker)continue;
      const available=look.visible!==false && look.enabled!==false && tokenUnlocked(look) && !!resolveInteraction({entryId:entry.id});
      const inspected=!!state.completedDialogues?.[entry.id];
      marker.hidden=!available || inspected;
      source.classList.toggle('can-inspect-desk-object',available);
      source.tabIndex=available && marker.hidden ? 0 : -1;
      if(available){
        source.setAttribute('aria-label',local(look,'name'));
        source.onclick=function(event){
          event.stopPropagation();
          marker.click();
        };
      }else source.onclick=null;
    }
  }
  function refreshInteractionMarkers(){
    root.querySelectorAll('.zg-story-zone-marker').forEach(function(mark){
      var zone=(cursorSettings.zones||[]).find(function(z){return z.id===mark.dataset.zoneId;});
      if(zone)syncZoneMarker(mark,zone);
    });
    root.querySelectorAll('[data-token-id]').forEach(function(el){
      var token=(cursorTokens||[]).find(function(t){return t.id===el.dataset.tokenId;}),original=token&&token.entryId?{entryId:token.entryId}:(data.interactions||{})[el.dataset.tokenId],interaction=resolveInteraction(original);
      if(token&&(token.requiresCompletedDialogues||token.unlessFlag||token.type==='note'&&token.entryId))
        el.hidden=token.visible===false||!tokenUnlocked(token);
      if(token&&token.keepInteractionMarker===true&&token.hideAfterInteraction!==true&&!token.pickup&&interaction){el.classList.toggle('is-inspected',!!state.completedDialogues?.[token.entryId]);return;}
      if(token&&token.markerUntilFlag&&!state.flags[token.markerUntilFlag])return;
      if(original&&(!interaction||interaction.markerVisible===false)){var marker=el.querySelector('.zg-story-interaction');if(marker)marker.remove();}
    });
    syncDeskInspections(root.querySelector('[data-play-world]'));
  }
  function blinkScene(commit,done,options,outgoingFrame){
    options=options||{};
    var mask=element('div','zg-story-scene-fade');
    mask.setAttribute('aria-hidden','true');
    mask.style.cssText='position:absolute;inset:0;background:#050807;z-index:2147483646;opacity:0;pointer-events:auto';
    mask.style.background=options.color==='white'?'#fff':'#050807';
    var caption=element('div','zg-scene-transition-caption',local(options,'text'));caption.style.cssText='position:absolute;inset:0;display:grid;place-items:center;padding:8%;text-align:center;font:clamp(24px,4vw,54px) Georgia,serif;color:'+(options.color==='white'?'#262218':'#efdfb5');mask.appendChild(caption);if(caption.textContent)mask.removeAttribute('aria-hidden');
    if(outgoingFrame)root.appendChild(outgoingFrame);
    root.appendChild(mask);
    var stopped=false,animation=null,waitTimer=0,travelAudio=null;
    var reduced=w.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function stop(){stopped=true;clearTimeout(waitTimer);if(travelAudio){travelAudio.pause();travelAudio.src='';}if(animation)animation.cancel();outgoingFrame?.remove();mask.remove();if(sceneFadeStop===stop)sceneFadeStop=null;}
    sceneFadeStop=stop;
    async function fade(from,to,duration){
      animation=mask.animate([{opacity:from},{opacity:to}],{duration:duration,easing:'ease-in-out',fill:'forwards'});
      try{await animation.finished;}catch(e){}
    }
    (async function(){var completed=false;
      try{
        await fade(0,1,reduced?80:options.color&&options.color!=='default'?650:220);
        if(stopped)return;
        commit();
        outgoingFrame?.remove();
        if(options.sound&&typeof sound!=='undefined'&&sound){travelAudio=new Audio(options.sound);travelAudio.volume=.3;travelAudio.playbackRate=Math.max(.5,Math.min(2,Number(options.soundRate)||1));travelAudio.preservesPitch=true;travelAudio.play().catch(function(){});}
        // Keep the swap covered while the new map images are decoded, with a bounded wait.
        var images=Array.from(root.querySelectorAll('[data-play-world] img'));
        await Promise.race([Promise.all(images.map(function(img){return img.decode?img.decode().catch(function(){}):Promise.resolve();})),new Promise(function(resolve){waitTimer=setTimeout(resolve,1000);})]);
        clearTimeout(waitTimer);
        if(stopped)return;
        if(caption.textContent||options.color&&options.color!=='default')await new Promise(function(resolve){waitTimer=setTimeout(resolve,Math.max(0,Math.min(15,Number(options.holdSeconds??2)))*1000);});
        if(stopped)return;
        await fade(1,0,reduced?100:options.color&&options.color!=='default'?650:320);
        if(!stopped)completed=true;
      }finally{stop();if(completed&&done)done();}
    })();
  }
  var introProgress=1,introRunning=false,introTimelineStop=null;
  function finishIntro(outgoingFrame){
    introTimelineStop=null;introRunning=false;sequenceBusy=false;root.focus();
    const gameplayVolume=data.intro?.gameplayAmbienceVolume;
    if(data.intro?.enabled && !data.testLocation && Number.isFinite(gameplayVolume) && scene.story){
      scene.story.volume=Math.max(0,Math.min(1,gameplayVolume));
      const audio=environment?.getAmbientAudio?.();
      if(audio){
        audio._storyGain=scene.story.volume;
        const gain=environment.getVolume()*audio._storyGain;
        if(musicMixer)musicMixer.gain(audio,gain,1200);
        else audio.volume=gain;
      }
    }
    if(data.testDialogueId)startDialogue(data.testDialogueId);
    else if(!data.testLocation && data.intro?.enabled && data.intro.afterSceneId && changeScene(data.intro.afterSceneId, null, null, false, false, outgoingFrame))return;
    else if(data.intro?.enabled&&data.intro.dialogueId&&(data.nodes||[]).some(function(n){return n.id===data.intro.dialogueId;}))startDialogue(data.intro.dialogueId);
    else if(firstVisitDialogue())startDialogue(firstVisitDialogue());
    else if(!data.testLocation)checkDialogueMilestones();
    else syncAlbumShortcut();
  }
  function afterIntro(){
    var sequence=data.intro?.enabled&&!data.testDialogueId&&(data.timelines||[]).find(function(s){return s.id===data.intro.timelineId;});
    if(!sequence||!w.ZargotaStoryTimeline){finishIntro();return;}
    var ambient=environment?.getAmbientAudio?.();
    if(sequence.audio&&sequence.audio!==scene.story?.ambience)ambient=null;
    sequenceBusy=true;
    var ownAudio=!ambient,restore=function(){if(ownAudio&&musicMixer)musicMixer.setSound(sound);};
    if(ownAudio&&musicMixer)musicMixer.setSound(false);
    var stop=w.ZargotaStoryTimeline.play(sequence,data,function(lastFrame){restore();finishIntro(lastFrame);},{audio:ambient,cinematic:true,sound:sound,poster:root.querySelector('.zg-intro-dialogue-image')});
    introTimelineStop=function(){stop();restore();};
  }
  var musicMixer=null,zoneClock=0,zoneClockAt=0;
  var cameraX=0,cameraY=0,cameraDrag=null,suppressMapClick=false,cameraKeyboard=null;
  function clone(value){var copy=JSON.parse(JSON.stringify(value));return w.ZargotaStoryAssets?w.ZargotaStoryAssets.repair(copy):copy;}
  function uk(){return !!(w.ZargotaI18n&&w.ZargotaI18n.getLocale()==='uk');}
  function t(ru,ua){return uk()?ua:ru;}
  function local(value,key){return String(uk()&&value[key+'Uk']||value[key]||'');}
  function questLabel(prefix,value){return value.trim()?prefix+value:'';}
  function element(tag,className,text){var el=document.createElement(tag);if(className)el.className=className;if(text!=null)el.textContent=text;return el;}
  function button(text,fn,className){var el=element('button',className,text);el.type='button';el.onclick=fn;return el;}
  function pointInside(point,polygon){var inside=false;for(var i=0,j=polygon.length-1;i<polygon.length;j=i++){var a=polygon[i],b=polygon[j];if((a[1]>point.y)!==(b[1]>point.y)&&point.x<(b[0]-a[0])*(point.y-a[1])/(b[1]-a[1])+a[0])inside=!inside;}return inside;}
  function pathAllowed(from,to,polygon){if(!polygon||polygon.length<3)return true;var steps=Math.max(1,Math.ceil(Math.hypot(to.x-from.x,to.y-from.y)*3));for(var i=0;i<=steps;i++){if(!pointInside({x:from.x+(to.x-from.x)*i/steps,y:from.y+(to.y-from.y)*i/steps},polygon))return false;}return true;}
  function createState(project){return{quests:w.ZargotaStoryQuests?w.ZargotaStoryQuests.create(project):null,nodeId:null,choice:null,completed:false,completedDialogues:{},visited:[],position:null,flags:{},character:w.ZargotaStoryActors?w.ZargotaStoryActors.character(project):null};}
  function available(link,run){
    if(link.exchangeOnce&&run.flags&&run.flags[link.exchangeOnce])return false;
    if(link.exchangeOnce&&Number((run.exchangeCounts||{})[link.exchangeOnce]||0)+Number(link.exchangeTakeQty)>Number(link.exchangeLimit||1))return false;
    if(link.requires&&!(run.flags&&Object.prototype.hasOwnProperty.call(run.flags,link.requires)&&run.flags[link.requires]))return false;
    if(link.unless&&run.flags?.[link.unless])return false;if(link.requiresNoItemId&&w.ZargotaCardEconomy?.count(run.character,link.requiresNoItemId)>0)return false;
    if(link.spendItemId&&!w.ZargotaStoryItems?.canSpend(run.character,link.spendItemId,Number(link.spendItemQty)))return false;
    if(!link.requiresItemId)return true;
    var needed=Number(link.requiresItemQty==null||link.requiresItemQty===''?1:link.requiresItemQty);
    if(!Number.isFinite(needed)||needed<1||Math.floor(needed)!==needed)return false;
    var count=((run.character||{}).inventoryItems||[]).reduce(function(total,item){
      if(item.itemId!==link.requiresItemId)return total;
      var qty=Number(item.qty==null?1:item.qty);
      return total+(Number.isFinite(qty)&&qty>0?Math.floor(qty):0);
    },0);
    return count>=needed;
  }
  function validDestination(project,link){var validNode=(project.nodes||[]).some(function(n){return n.id===link.to;});if(link.sceneId)return(project.scenes||[]).some(function(s){return s.id===link.sceneId&&s.scene;})&&(!link.to||validNode);return validNode||(!link.to&&!!link.effect);}
  function choose(project,run,nodeId,linkId){var node=project.nodes.find(function(n){return n.id===nodeId;}),link=node&&(node.links||[]).find(function(l){return l.id===linkId;});if(!link||!available(link,run)||!validDestination(project,link))return null;var toyRole=toyLinkRole(project,nodeId,link);if(toyRole&&(!w.ZargotaToyStageCore?.canChoose(run,project.presentation?.esterosResolve,toyRole)||run.toyRoleReady!==nodeId+':'+w.ZargotaToyStageCore.result(run,project.presentation?.esterosResolve).hope))return null;if(link.exchangeTakeId&&(!w.ZargotaStoryItems||!w.ZargotaStoryItems.exchange(project,run,link)))return null;if(link.spendItemId&&!w.ZargotaStoryItems?.spend(run.character,link.spendItemId,Number(link.spendItemQty)))return null;if(link.effect){run.choice=link.effect;run.flags=run.flags||{};run.flags[link.effect]=true;}return{to:link.to,sceneId:link.sceneId||'',directPassage:link.directPassage===true,sound:link.sound||'',delayMs:Math.max(0,Math.min(60000,Number(link.delayMs)||0))};}
  function interactionRadius(token){return 8*Math.max(1,Math.min(3,Number(token&&token.interactionRadiusScale)||1));}
  w.ZargotaStoryRules={createState:createState,choose:choose,validDestination:validDestination,pathAllowed:pathAllowed,interactionRadius:interactionRadius};
  var audioUnlockPending=false,strideDistance=0,slidePlayback=null,previousLine='',screenFxStop=null,imageMotionStop=null;
  function settleWalk(){if(!root)return;root.querySelectorAll('.is-walking').forEach(function(token){w.ZargotaStoryWalk.stop(token);});}
  function cancel(keepSceneMusic,keepInjury){coachInspection=null;pendingCoachArrival=null;coachCruising=false;clearBurnVision();clearAlbumShortcut();if(objectLift){objectLift.dispose();objectLift=null;}if(introTimelineStop){introTimelineStop();introTimelineStop=null;}root?.classList.remove('is-toy-black-transition','is-toy-black-narration','is-toy-silent-ending','is-toy-epilogue');toyEndingMusic?.stop();toyEndingMusic=null;root?.querySelector('.zg-toy-episode-end')?.remove();if(reedsInjury&&!keepInjury){reedsInjury.dispose();reedsInjury=null;}stopToyReveal();stopToyTalk();if(tokenAmbush){tokenAmbush.dispose();tokenAmbush=null;}movementDestination=null;root?.querySelectorAll('.zg-dread-death').forEach(function(el){el.close();el.remove();});if(dreadBurstStop){dreadBurstStop();dreadBurstStop=null;}if(dreadEncounter){dreadEncounter.dispose();dreadEncounter=null;}dreadZoom=1;clearInterval(zoneClock);zoneClock=0;w.ZargotaStoryBlink?.cancel();conversationEntryId='';w.ZargotaSnakeReach?.stopBiteEffect();if(resolveStop){resolveStop();resolveStop=null;}if(cameraKeyboard)cameraKeyboard.clear();if(imageSecretsStop){imageSecretsStop();imageSecretsStop=null;}if(questActionStop){questActionStop();questActionStop=null;}if(w.ZargotaStorySecrets)w.ZargotaStorySecrets.close();if(w.ZargotaStoryTravelMap)w.ZargotaStoryTravelMap.close();if(cardGameStop){cardGameStop();cardGameStop=null;}if(sceneFadeStop)sceneFadeStop();if(musicMixer)musicMixer.reset(keepSceneMusic===true);if(questAudio){questAudio.dispose();questAudio=null;}if(questActionStop){questActionStop();questActionStop=null;}readingHistory=[];readingCursor=-1;readingBlock=0;if(screenFxStop){screenFxStop();screenFxStop=null;}if(imageMotionStop){imageMotionStop();imageMotionStop=null;}if(slidePlayback){slidePlayback.cancel();slidePlayback=null;}previousLine='';if(cameraEventStop){cameraEventStop();cameraEventStop=null;}cameraReturn=false;introRunning=false;introProgress=1;if(w.ZargotaStoryIntro)w.ZargotaStoryIntro.cancel();sequenceBusy=false;if(w.ZargotaStorySequence)w.ZargotaStorySequence.cancel();clearInterval(timer);clearTimeout(transition);cancelAnimationFrame(frame);timer=transition=frame=0;settleWalk();}
  function blip(){if(!sound||current&&current.typingSound==='off')return;try{audio=audio||new (w.AudioContext||w.webkitAudioContext)();if(audio.state==='suspended')audio.resume();var osc=audio.createOscillator(),gain=audio.createGain();osc.type=current&&current.typingSound==='click'?'square':'triangle';osc.frequency.value=current&&current.speaker==='brother'?125:170;gain.gain.setValueAtTime(.012,audio.currentTime);gain.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.045);osc.connect(gain);gain.connect(audio.destination);osc.start();osc.stop(audio.currentTime+.05);}catch(ignore){}}
  function ensure(){
    if(root)return;root=element('section','zg-story-player');root.id='zg-story-player';root.setAttribute('aria-label',t('Прохождение сюжетного эпизода','Проходження сюжетного епізоду'));root.tabIndex=-1;
    root.innerHTML='<div class="zg-story-world-wrap"><div class="zg-story-play-world" data-play-world></div></div><div class="zg-story-shade"></div><aside class="zg-story-quest"><small data-play-episode></small><h1 data-play-title></h1><p data-play-objective></p></aside><nav class="zg-story-play-tools"></nav><div class="zg-story-play-hint" data-play-hint></div><section class="zg-story-dialogue" hidden><div class="zg-story-speaker-frame"><img class="zg-story-speaker-portrait" alt=""></div><div class="zg-story-dialogue-body"><div class="zg-story-speaker-name"></div><p class="zg-story-line" tabindex="0"></p><div class="zg-story-answers"></div></div></section>';
    document.body.appendChild(root);
    root.querySelector('.zg-story-dialogue').addEventListener('click', function(event) {
      if (!isLecture(current) || !current.bookReading || sequenceBusy || transition) return;
      if (event.target.closest('button,a,input,select,textarea,[contenteditable=true]')) return;
      advanceReading();
    });
    // Reading shortcuts do not imply focus navigation; only Tab enables focus rings.
    root.addEventListener('pointerdown',function(){root.classList.remove('is-keyboard-navigation');},true);
    // Flush the draft before a toolbar action computes its optimistic-save snapshot.
    // Keep focus until click so blur cannot move/rebuild a button between down and up.
    root.addEventListener('pointerdown',function(e){if(liveTextEdit&&e.button===0&&e.target.closest('.zg-live-page-tools button,.zg-dialogue-page-nav button,.zg-story-answers button'))e.preventDefault();},true);
    root.addEventListener('click',function(e){if(liveTextEdit&&!e.target.closest('.zg-story-line')&&!finishTextEdit(false)){e.preventDefault();e.stopImmediatePropagation();root.querySelector('.zg-story-line').focus({preventScroll:true});}},true);
    // Keep browser selection, image dragging and secondary clicks out of gameplay.
    function preventBrowserInteraction(e){if(!e.target.closest('input,textarea,[contenteditable]:not([contenteditable="false"])'))e.preventDefault();}
    root.addEventListener('contextmenu',preventBrowserInteraction);
    root.addEventListener('selectstart',preventBrowserInteraction);
    root.addEventListener('dragstart',preventBrowserInteraction);
    root.querySelector('[data-play-world]').addEventListener('click',mapClick);
    if(w.ZargotaStoryQuestPolish)w.ZargotaStoryQuestPolish.install(root);
    var wrap=root.querySelector('.zg-story-world-wrap');
    function canUseMapCamera(){
      if(!root.classList.contains('open')||current||introRunning||sequenceBusy||sceneFadeStop||cardGameStop||liveTextEdit||root.querySelector('.zg-play-settings[open]')||document.querySelector('dialog[open],#zg-story-actors:not([hidden])'))return false;
      return true;
    }
    function canPanCamera(){
      if(!canUseMapCamera())return false;
      var width=Number(scene.boardWidth||24)*Number(scene.gridSize||64),height=Number(scene.boardHeight||16)*Number(scene.gridSize||64),settings=scene.story||{},view=w.ZargotaStoryCamera.layout(innerWidth,innerHeight,width,height,settings.cameraZoom||1,0,0,settings.cameraFit);
      return width*view.scale>innerWidth+.5||height*view.scale>innerHeight+.5;
    }
    cameraKeyboard=w.ZargotaStoryCamera.keyboard({enabled:function(){return !cameraDrag&&canPanCamera()&&(!document.activeElement||document.activeElement===document.body||root.contains(document.activeElement));},move:function(dx,dy){cameraX+=dx;cameraY+=dy;resize();}});
    wrap.addEventListener('wheel',function(e){
      if(scene?.story?.wheelZoom && !cameraDrag && !e.shiftKey && !e.metaKey && e.deltaY && canUseMapCamera()){
        e.preventDefault();
        const unit=e.deltaMode===1?16:e.deltaMode===2?innerHeight:1;
        const oldZoom=scene.story.cameraZoom||1;
        const zoom=Math.max(1,Math.min(scene.story.wheelZoom.max||1.5,oldZoom*Math.exp(-e.deltaY*unit*.0015)));
        const factor=zoom/oldZoom;
        cameraX=(e.clientX-innerWidth/2)*(1-factor)+cameraX*factor;
        cameraY=(e.clientY-innerHeight/2)*(1-factor)+cameraY*factor;
        scene.story.cameraZoom=zoom;
        resize();
        return;
      }
      if(e.ctrlKey||e.metaKey||cameraDrag||!canPanCamera())return;
      e.preventDefault();var unit=e.deltaMode===1?16:e.deltaMode===2?innerHeight:1;
      cameraX-=(e.deltaX+(e.shiftKey?e.deltaY:0))*unit;cameraY-=(e.shiftKey?0:e.deltaY)*unit;resize();
    },{passive:false});
    wrap.addEventListener('auxclick',function(e){if(e.button===1)e.preventDefault();});

    wrap.addEventListener('pointerdown',function(e){suppressMapClick=false;if(!(e.button===1||(e.button===0&&e.altKey))||!canPanCamera())return;e.preventDefault();cameraDrag={button:e.button,id:e.pointerId,x:e.clientX,y:e.clientY,ox:cameraX,oy:cameraY,moved:false};wrap.setPointerCapture(e.pointerId);});
    wrap.addEventListener('pointermove',function(e){if(!cameraDrag||cameraDrag.id!==e.pointerId)return;var dx=e.clientX-cameraDrag.x,dy=e.clientY-cameraDrag.y;if(Math.hypot(dx,dy)>5)cameraDrag.moved=true;if(cameraDrag.moved){cameraX=cameraDrag.ox+dx;cameraY=cameraDrag.oy+dy;resize();}});
    wrap.addEventListener('pointerup',function(){if(cameraDrag){suppressMapClick=cameraDrag.moved&&cameraDrag.button===0;cameraDrag=null;}});
    wrap.addEventListener('pointercancel',function(){cameraDrag=null;suppressMapClick=false;});
    wrap.addEventListener('click',function(e){if(suppressMapClick){e.preventDefault();e.stopPropagation();suppressMapClick=false;}},true);
    if(w.ZargotaStoryCursor)gameCursor=w.ZargotaStoryCursor.install(root,function(e){
      const cabinControl=e.target.closest('.zg-coach-shade,.zg-coach-lantern,.zg-coach-prop');
      if(cabinControl)return canUseCoachControl(cabinControl)
        ? (cabinControl.classList.contains('zg-coach-shade')?{take:true}:{inspect:true}) : {};
      if(!state||current||introRunning||sequenceBusy||!e.target.closest('[data-play-world]'))return {};
      var object=e.target.closest('[data-token-id],[data-zone-id]');
      if(object&&object.dataset.tokenId!==data.heroTokenId){
        var target=object.dataset.tokenId?cursorTokens.find(function(t){return t.id===object.dataset.tokenId;}):((cursorSettings||scene.story||{}).zones||[]).find(function(z){return z.id===object.dataset.zoneId;});
        if(object.dataset.zoneId&&target?.sceneId)return object.classList.contains('is-doorway')?{take:true}:{};
        return w.ZargotaStoryCursor.action(target);
      }
      if(scene.story?.passengerView)return {};
      var p=mapPoint(e),settings=cursorSettings||(scene.story||{});
      var zone=w.ZargotaStoryEnvironment&&w.ZargotaStoryEnvironment.blockedZone(settings.zones,state.position,p,state.flags);
      if(zone)return {key:state.sceneId+':zone:'+zone.id};
      return !pathAllowed(state.position,p,settings.walkable||data.walkable)?{key:state.sceneId+':boundary'}:{};
    });
    root.querySelector('.zg-story-line').onclick=function(){if(liveTextEdit || (current?.bookReading && isLecture(current)))return;if(!beginTextEdit())reveal();};root.querySelector('.zg-story-line').onblur=function(){finishTextEdit(false);};
    function unlockAudio(){if(audioUnlockPending&&sound){audioUnlockPending=false;if(environment)environment.setSound(true);if(musicMixer)musicMixer.setSound(true);}}root.addEventListener('pointerdown',unlockAudio,{capture:true});root.addEventListener('keydown',unlockAudio,{capture:true});document.addEventListener('keydown',function(e){if(!root.classList.contains('open')||(!root.contains(e.target)&&e.target!==document.body))return;if(e.target.closest?.('.zg-dread-look,.zg-dread-burst,.zg-dread-death,.zg-family-meal,.zg-toy-stage'))return;if(e.key==='Tab')root.classList.add('is-keyboard-navigation');if(e.target.closest?.('.zg-live-page-tools,[data-live-page-target]')&&(!['ArrowLeft','ArrowRight'].includes(e.key)||e.target.closest('input,textarea,select,[contenteditable=true],[contenteditable=plaintext-only]')))return;if(liveTextEdit){if(e.key==='Escape'){e.preventDefault();finishTextEdit(true);root.querySelector('.zg-story-line').blur();}else if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();if(finishTextEdit(false))root.querySelector('.zg-story-line').blur();}e.stopImmediatePropagation();return;}if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();if(isLecture(current))return;if(objectLift&&current?.objectInspection?.sketchbook){completeBook();return;}if(w.ZargotaStoryTravelMap?.isOpen()){if(!current)w.ZargotaStoryTravelMap.close();return;}exit();return;}if(sceneFadeStop){e.preventDefault();e.stopImmediatePropagation();return;}if(!current||e.target.closest('input,textarea,select,summary,[contenteditable=true],.zg-play-settings'))return;var back=e.key==='Backspace'||e.key==='ArrowLeft',next=e.key==='ArrowRight'||(e.key===' '||(e.key==='Enter'&&!e.target.closest('button'))),skip=['s','S','і','І'].includes(e.key);if(!back&&!next&&!skip)return;if(e.key===' '&&(e.target.closest('.zg-sketch-reader button,.zg-coach-shade,.zg-coach-lantern') || (isLecture(current) && e.target.closest('.zg-lecture-turn button,.zg-dialogue-page-nav button'))))return;if(e.key===' '&&root.classList.contains('is-keyboard-navigation')&&e.target.matches('.zg-story-answers button')&&!timer&&!transition&&!sequenceBusy)return;e.preventDefault();e.stopImmediatePropagation();unlockAudio();root.focus({preventScroll:true});if(e.repeat||transition||sequenceBusy)return;if(w.getSelection())w.getSelection().removeAllRanges();if(back)backReading();else if(skip)skipReading();else advanceReading();},true);
    w.addEventListener('resize',resize);
  }
  function resize(){if(!root||!root.classList.contains('open'))return;w.ZargotaStoryHud.apply(root,data);if(current&&w.ZargotaStoryDialogueLayout)w.ZargotaStoryDialogueLayout.fit(root,root.querySelector('.zg-story-dialogue'),data,(data.nodes||[]).find(function(n){return n.id===current.id;}));var world=root.querySelector('[data-play-world]'),width=Number(scene.boardWidth||24)*Number(scene.gridSize||64),height=Number(scene.boardHeight||16)*Number(scene.gridSize||64),c=w.ZargotaStoryCamera.layout(innerWidth,innerHeight,width,height,(scene.story||{}).cameraZoom||1,cameraX,cameraY,(scene.story||{}).cameraFit);cameraX=c.x;cameraY=c.y;world.style.width=width+'px';world.style.height=height+'px';var displayX=c.x,displayY=c.y;if(dreadZoom>1&&state?.position){var extra=dreadZoom-1;displayX+=(50-state.position.x)*width*c.scale*extra/100;displayY+=(50-state.position.y)*height*c.scale*extra/100;c.scale*=dreadZoom;}var introFrame=w.ZargotaStoryIntro.sample(introProgress);world.style.transform='translate(calc(-50% + '+displayX+'px),calc(-50% + '+(displayY-innerHeight*introFrame.lift)+'px)) scale('+(c.scale*introFrame.scale)+')';}
  function focusHero(){var c=w.ZargotaStoryCamera.focus(scene,state.position,innerWidth,innerHeight);cameraX=c.x;cameraY=c.y;resize();}
function startZoneClock(){
    clearInterval(zoneClock);zoneClock=0;if(!((scene.story||{}).zones||[]).some(function(z){return z.delaySeconds>0||z.musicEvent;}))return;zoneClockAt=performance.now();
    zoneClock=setInterval(function(){var now=performance.now(),elapsed=now-zoneClockAt;zoneClockAt=now;if(!root?.classList.contains("open")||document.hidden||current||sequenceBusy||introRunning||sceneFadeStop||cardGameStop||resolveStop||w.ZargotaStoryTravelMap?.isOpen()||(root.querySelector(".zg-story-inspection:not([hidden])")||document.querySelector("#zg-story-actors:not([hidden]), dialog.zg-story-item-inspection[open]")))return;fireZones(null,Math.min(250,elapsed));},200);
  }
  function mountCoachProps(world){
    function addProp(kind,label,viewBox,outline,inspect){
      const prop=button('',function(event){
        event.stopPropagation();
        if(!canUseCoachControl(prop))return;
        inspect(prop);
      },'zg-coach-prop is-'+kind);
      const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
      svg.setAttribute('viewBox',viewBox);
      svg.setAttribute('preserveAspectRatio','none');
      svg.setAttribute('aria-hidden','true');
      const edge=document.createElementNS(svg.namespaceURI,'path');
      edge.setAttribute('d',outline);
      svg.appendChild(edge);
      prop.appendChild(svg);
      prop.setAttribute('aria-label',label);
      world.appendChild(prop);
    }
    const map=(state.character.inventoryItems||[]).find(item=>item.itemId==='linin-dorogograd-map' && item.qty!==0);
    if(map)addProp('map',local(map,'name'),'511 245 180 70',
      'M514 279 L518 274 L521 274 L525 269 L529 269 L533 264 L537 263 L540 258 L546 256 L552 248 Q553 246 557 248 L611 256 L615 254 L628 256 L629 258 L684 265 Q688 264 687 270 L685 276 L686 278 L682 285 L684 286 L677 304 L677 310 L673 312 L606 303 L602 307 L583 304 L580 301 L515 290 L513 287 L516 284 Z',trigger=>w.ZargotaStoryActors.inspectItem(map,trigger,()=>sound));
    addProp('case',t('Осмотреть чемодан','Оглянути валізу'),'437 350 158 90',
      'M440 363 Q441 358 448 357 L456 354 L589 377 L589 384 L585 436 L442 411 Q439 410 440 406 Z',()=>{
      hint(t('Чемодан заперт на ключ.','Валізу замкнено на ключ.'));
    });
  }
  let coachWindowCamera, coachCruising=false, coachInspection=null, pendingCoachArrival=null;
  function canInspectCoachCabin(){
    return coachCruising && !current && !coachInspection && !transition && !introRunning &&
      !sceneFadeStop && !liveTextEdit && !objectLift && !cardGameStop;
  }
  function resumeCoachArrival(){
    if(!pendingCoachArrival || coachInspection || document.querySelector('#zg-story-actors.zg-story-play-bag:not([hidden])'))return;
    const arrive=pendingCoachArrival;
    pendingCoachArrival=null;
    coachCruising=false;
    arrive();
  }
  function canUseCoachControl(control){
    if(!state || coachInspection || transition || introRunning || sceneFadeStop || liveTextEdit || objectLift || cardGameStop)return false;
    if(!scene?.story?.passengerView)return !current && !sequenceBusy;
    if(sequenceBusy && !coachCruising)return false;
    if(current && !control.classList.contains('zg-coach-shade'))return false;
    if(current?.coachWindowRequest && !state.flags[current.id+':opened-windows'] && control.classList.contains('zg-coach-shade'))
      return control.hasAttribute('data-open-window');
    return true;
  }
  function setWagonStopped(stopped){
    if(!scene.story?.wagonRide || !!state.stoppedWagonScenes?.[state.sceneId]===stopped)return;
    state.stoppedWagonScenes ||= {};
    if(stopped)state.stoppedWagonScenes[state.sceneId]=true;
    else delete state.stoppedWagonScenes[state.sceneId];
    w.ZargotaStoryWagonMotion?.setMoving(root.querySelector('[data-play-world]'),!stopped);
  }
  function coachForestRide(timing,done){
    const wagon=w.ZargotaStoryWagonMotion;
    if(!scene.story?.passengerView || !wagon?.forestRide || state.forestWagonScenes?.[state.sceneId]){done();return;}
    setWagonStopped(false);
    // The preceding choice has been taken. Its hidden page must not receive input on the road.
    current=null;state.nodeId=null;
    coachCruising=true;
    syncAlbumShortcut();
    const cancelRide=wagon.forestRide(root.querySelector('[data-play-world]'),timing,function(){
      state.forestWagonScenes ||= {};
      state.forestWagonScenes[state.sceneId]=true;
      done();
    });
    return function(){coachCruising=false;cancelRide?.();};
  }
  function coachStop(done){
    const wagon=w.ZargotaStoryWagonMotion;
    if(!scene.story?.wagonRide || !wagon?.whenStopped){done();return;}
    setWagonStopped(true);
    return wagon.whenStopped(root.querySelector('[data-play-world]'),done);
  }
  function carriageSoundSpeed(speed,fadeMs){
    const wheels=environment?.getAmbientAudio?.();
    if(!wheels)return;
    const gain=(scene.story.volume??1)*speed;
    wheels._storyGain=gain;
    const volume=environment.getVolume()*gain;
    if(musicMixer)musicMixer.gain(wheels,volume,fadeMs);else wheels.volume=volume;
  }
  function passengerExit(action,hide,next){
    const passenger=root.querySelector('[data-play-world] [data-token-id="'+CSS.escape(action.id)+'"]');
    const reduced=w.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if(!passenger || passenger.hidden){hide();next();return;}
    const movement=passenger.animate(reduced?[{opacity:1},{opacity:.7}]:[
      {offset:0,translate:'0 0',filter:'blur(0px)',opacity:1},
      {offset:.38,translate:'-2% -2%',filter:'blur(.5px)',opacity:.98},
      {offset:1,translate:'-13% 3%',filter:'blur(3px)',opacity:.42}
    ],{duration:reduced?100:410,easing:'ease-in',fill:'forwards'});
    let cancelled=false,blinking=false;
    movement.onfinish=function(){
      if(cancelled)return;
      blinking=w.ZargotaStoryBlink?.run(hide,function(){blinking=false;next();})||false;
      if(!blinking){hide();next();}
    };
    return function(){cancelled=true;movement.cancel();if(blinking)w.ZargotaStoryBlink.cancel();};
  }
  function closeBoardingShades(node){
    if(!node || !scene.story?.passengerView || !(node.coachWindowRequest || node.slides?.some(p=>p.coachWindowRequest)))return;
    const boarded=node.id+':boarding-shades';
    if(state.flags[boarded] || state.flags[node.id+':opened-windows'])return;
    state.flags[boarded]=true;
    if(state.visited.includes(node.id))return; // An older save may already have one shade raised.
    for(const shade of root.querySelectorAll('.zg-coach-shade')){
      state.flags[shade.dataset.closedFlag]=true;
      shade.setAttribute('aria-pressed','true');
    }
  }
  function markCoachShade(shade,show){
    const closed=shade.getAttribute('aria-pressed')==='true';
    shade.toggleAttribute('data-open-window',show && closed);
    if(show && closed){
      const action=shade.classList.contains('is-leather') ? t('Поднять кожаную штору','Підняти шкіряну штору')
        : t('Раздвинуть занавески','Розсунути фіранки');
      shade.title=action;
      shade.setAttribute('aria-description',action);
    }else{
      shade.removeAttribute('title');
      shade.removeAttribute('aria-description');
    }
  }
  function markCoachWindows(show){
    for(const shade of root.querySelectorAll('.zg-coach-shade')){
      markCoachShade(shade,show);
    }
    if(!show){
      if(coachWindowCamera?.scene===scene){
        cameraX=coachWindowCamera.x;cameraY=coachWindowCamera.y;
        resize();
      }
      coachWindowCamera=null;
      return;
    }
    // Keep both targets reachable when boarding with the camera zoomed in on Boblin.
    const targets=[...root.querySelectorAll('.zg-coach-shade[data-open-window]')].map(el=>el.getBoundingClientRect());
    if(!targets.length)return;
    const x=targets.map(r=>r.left+r.width*.5),y=targets.map(r=>r.top+r.height*.51);
    const bottom=root.querySelector('.zg-story-dialogue').getBoundingClientRect().top;
    const dx=Math.max(36-Math.min(...x),Math.min(0,innerWidth-36-Math.max(...x)));
    const dy=Math.max(64-Math.min(...y),Math.min(0,bottom-32-Math.max(...y)));
    if(Math.abs(dx)+Math.abs(dy)>1){
      coachWindowCamera ||= {scene,x:cameraX,y:cameraY};
      cameraX+=dx;cameraY+=dy;
      resize();
    }
  }
  function mountCoachShade(world, layer, material){
    const flag = layer.id + '-closed';
    if(!(flag in state.flags) && scene.story?.passengerView){
      const boarding = data.nodes.find(node => node.editorSceneId===state.sceneId &&
        (node.coachWindowRequest || node.slides?.some(page=>page.coachWindowRequest)));
      if(boarding && !state.flags[boarding.id+':opened-windows'] && !state.completedDialogues?.[boarding.id] && !state.flags['linin-riding-home-alone']){
        state.flags[flag] = true;
      }
    }
    let folding;
    const shade = button('', function(event){
      event.stopPropagation();
      const requested=shade.hasAttribute('data-open-window') && current?.coachWindowRequest;
      if(!canUseCoachControl(shade)) return;
      const previous=!!state.flags[flag];
      const previousFrame=folding?.playState==='running' ? folding.effect.getComputedTiming().progress : null;
      const from=previousFrame==null ? (previous?40:0) : Math.round(folding.from+(folding.to-folding.from)*previousFrame);
      folding?.cancel();
      state.flags[flag] = !previous;
      shade.setAttribute('aria-pressed', String(state.flags[flag]));
      if(previous && sound)environment?.play('assets/stories/audio/heavy-cloth-rustle-jacobzeier-163164.mp3',false,.48);
      const to=state.flags[flag]?40:0;
      if(from!==to && !matchMedia('(prefers-reduced-motion: reduce)').matches){
        const frames=[];
        for(let i=from;;i+=Math.sign(to-from)){
          frames.push({backgroundPosition:(i%7)*100/6+'% '+Math.floor(i/7)*20+'%',easing:'steps(1,end)'});
          if(i===to)break;
        }
        folding=shade.animate(frames,{pseudoElement:'::before',duration:690*Math.abs(to-from)/40});
        folding.from=from;folding.to=to;
      }
      if(requested){
        markCoachShade(shade,false);
        if(!root.querySelector('.zg-coach-shade[data-open-window]')){
          // Release the existing story link with its authored effects and destination.
          state.flags[current.id+':opened-windows']=true;
          renderAnswers();
          root.querySelector('.zg-story-answers button:only-child')?.click();
        }
      }
    }, 'zg-coach-shade is-' + material);
    shade.dataset.closedFlag=flag;
    shade.setAttribute('aria-pressed', String(!!state.flags[flag]));
    shade.setAttribute('aria-label', material === 'leather'
      ? t('Кожаная штора', 'Шкіряна штора')
      : t('Дверные шторки', 'Дверні фіранки'));
    shade.style.opacity = layer.opacity ?? 1;
    world.appendChild(shade);
    if(current?.coachWindowRequest && !state.flags[current.id+':opened-windows'] && !timer && state.flags[flag] && readingCursor===readingHistory.length-1)
      markCoachShade(shade,true);
  }
  let burnTimer, burnCue;
  // A personal inspection gets its own reading history while the carriage keeps moving.
  function beginCoachInspection(){
    coachInspection={entry:conversationEntryId,history:readingHistory,cursor:readingCursor,block:readingBlock,previousLine,
      duringRide:coachCruising};
    conversationEntryId='';previousLine='';
    readingHistory=[];readingCursor=-1;
    sequenceBusy=false;
    return coachInspection;
  }
  function returnFromCoachInspection(saved=coachInspection){
    if(!saved || saved!==coachInspection)return;
    coachInspection=null;
    sequenceBusy=saved.duringRide;
    conversationEntryId=saved.entry;previousLine=saved.previousLine;
    readingHistory=saved.history;readingCursor=saved.cursor;readingBlock=saved.block;
    resumeCoachArrival();
  }
  const burnFigures='assets/stories/objects/lin-in/lantern-burn-vision.webp';
  const burnSound='assets/stories/audio/lin-in/lantern-burn-pulse.wav';
  let burnArt, burnSoundPreload;
  function holdBurnInput(event){
    if(event.key==='Escape')return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }
  function releaseBurnCue(){
    if(!burnCue)return;
    burnCue.removeEventListener('ended',releaseBurnCue);
    burnCue.removeEventListener('error',releaseBurnCue);
    burnCue.removeEventListener('emptied',releaseBurnCue);
    burnCue=null;
    musicMixer?.clearBackgroundDuck('coach-burn');
  }
  function clearBurnVision(keepPulse=false){
    clearTimeout(burnTimer);
    if(!keepPulse)releaseBurnCue();
    w.removeEventListener('keydown',holdBurnInput,true);
    root?.classList.remove('is-coach-burn-stunned');
    root?.querySelector('.zg-coach-burn-vision')?.remove();
  }
  function showBurnVision(){
    clearBurnVision();
    sequenceBusy=true;
    const vision=element('div','zg-coach-burn-vision');
    vision.setAttribute('aria-hidden','true');
    vision.appendChild(burnArt);
    root.appendChild(vision);
    root.classList.add('is-coach-burn-stunned');
    w.addEventListener('keydown',holdBurnInput,true);
    // This is an injury from touching the lamp, independent of dialogue history.
    takeStoryDamage(1,1);
    if(sound){
      musicMixer?.duckMusic('coach-burn',{level:.05,attackMs:80,holdMs:2450,releaseMs:950});
      burnCue=environment?.play(burnSound,false,.96,null,null,releaseBurnCue);
      if(burnCue){
        musicMixer?.backgroundDuck('coach-burn',.2);
        burnCue.addEventListener('ended',releaseBurnCue,{once:true});
        burnCue.addEventListener('error',releaseBurnCue,{once:true});
        burnCue.addEventListener('emptied',releaseBurnCue,{once:true});
      }
    }
    burnTimer=setTimeout(()=>{
      clearBurnVision(true);
      sequenceBusy=false;
      if(data.nodes.some(n=>n.id==='linin-coach-burn-memory'))startDialogue('linin-coach-burn-memory');
      else{
        returnFromCoachInspection();
        hint(t('Что это было?','Що це було?'));
      }
    },1180);
  }
  function mountCoachLantern(world){
    if(!burnArt){
      burnArt=element('img','zg-burn-figures');
      burnArt.alt='';
      burnArt.src=burnFigures;
    }
    if(!burnSoundPreload)burnSoundPreload=new Audio(burnSound);
    const heatStart='linin-lantern-lit-since';
    const burned='linin-lantern-burned';
    if(state.visited?.includes('linin-coach-burn-memory'))state.flags[burned]=true;
    if(!state.flags['linin-lantern-extinguished'] && state.flags[heatStart]==null)state.flags[heatStart]=Date.now();
    const lamp = button('', function(event){
      event.stopPropagation();
      if(!canUseCoachControl(lamp)) return;
      const lighting=!!state.flags['linin-lantern-extinguished'];
      if(!lighting && state.flags[burned]){
        const id='linin-coach-lantern-refusal';
        // Older episode exports predate the authored refusal. Supply it in the playthrough copy.
        if(!data.nodes.some(node=>node.id===id)){
          data.nodes.push({id,kind:'dialogue',speaker:'lin-in',emotion:'thinking',showPortrait:true,
            firstShowPortrait:true,text:'Не хочу.',textUk:'Не хочу.',typingSound:'off',links:[]});
        }
        beginCoachInspection();
        startDialogue(id);
        return;
      }
      if(!lighting && Date.now()-state.flags[heatStart]>=10000){
        state.flags[burned]=true;
        beginCoachInspection();
        showBurnVision();
      }
      state.flags['linin-lantern-extinguished']=!lighting;
      state.flags[heatStart]=lighting?Date.now():null;
      syncLight();
    }, 'zg-coach-lantern');
    const housing = element('img');
    housing.src = 'assets/stories/objects/lin-in/stagecoach-lantern/unlit-sprite.png';
    housing.alt = '';
    housing.draggable = false;
    const glow = element('span', 'zg-coach-candlelight');
    const flame = element('span', 'zg-coach-flame');
    glow.setAttribute('aria-hidden','true');
    flame.setAttribute('aria-hidden','true');
    lamp.append(housing, glow, flame);
    function syncLight(){
      const lit = !state.flags['linin-lantern-extinguished'];
      lamp.setAttribute('aria-pressed', String(lit));
      lamp.setAttribute('aria-label', t('Фонарь', 'Ліхтар'));
      lamp.title = lit ? t('Потушить фонарь', 'Загасити ліхтар') : t('Зажечь фонарь', 'Запалити ліхтар');
      if(lit && state.flags[burned])lamp.title=t('Потянуться к фонарю','Потягнутися до ліхтаря');
    }
    syncLight();
    world.appendChild(lamp);
  }
  function presentPassenger(page){
    if(scene?.story?.passengerView)w.ZargotaCoachPassengerRig?.present(root.querySelector('[data-play-world]'),page);
  }
function renderWorld(){if(w.ZargotaStoryQuests&&w.ZargotaStoryQuests.enter)w.ZargotaStoryQuests.enter(data,state.quests,state.sceneId||data.startSceneId||data.activeSceneId||"",state);renderQuests();var view=w.ZargotaStoryQuests?w.ZargotaStoryQuests.gatedScene(data,scene,state.sceneId||data.startSceneId||data.activeSceneId||'',state.quests):scene;if(w.ZargotaStoryFollowers)w.ZargotaStoryFollowers.prepare(view,state.quests,state.sceneId,data.heroTokenId,state.position);settleWalk();strideDistance=0;
    gameCursor?.setDeskMode?.(state.sceneId==='scene-linin-lecture-desk');
    cursorSettings=view.story||{};cursorTokens=view.tokens||[];
    // Quest redraws must use the live position, not the authored scene spawn.
    if(state.position)view=Object.assign({},view,{tokens:(view.tokens||[]).map(function(token){return token.id===data.heroTokenId?Object.assign({},token,{x:state.position.x,y:state.position.y}):token;})});
    // Passenger views fill the desktop window, including episodes saved with the old contain fit.
    if(scene.story?.passengerView){
      scene.story.cameraFit='cover';
      scene.story.wheelZoom ||= {max:1.65};
    }
    cameraX=Number((scene.story||{}).cameraOffsetX||0)*innerWidth;cameraY=Number((scene.story||{}).cameraOffsetY||0)*innerHeight;cameraDrag=null;suppressMapClick=false;
    var world=root.querySelector('[data-play-world]');
    world.parentElement.classList.toggle('is-passenger-viewport',!!view.story?.passengerView);
    const panoramaPhases = new Map();
    for(const strip of world.querySelectorAll('.zg-story-window-panorama[data-pan-key]')){
      panoramaPhases.set(strip.dataset.panKey, strip.getAnimations()[0]?.currentTime ?? 0);
    }
    world.replaceChildren();(view.tokens||[]).concat((view.story||{}).zones||[]).forEach(function(item){if((state.consumed||{})[(state.sceneId||data.startSceneId||data.activeSceneId||'')+':'+item.id]&&!(item.keepInteractionMarker===true&&item.hideAfterInteraction!==true&&!item.pickup)){item.visible=false;item.enabled=false;}});
    let coachDoor;
    const visibleLayers=(view.layers||[]).filter(l=>l.visible!==false);
    const roadLayers=visibleLayers.filter(l=>l.panWidth>=1 && l.panSeconds>0 && /\/country-(sky|clouds|ridge|meadow|copse|verge)\.webp$/.test(l.image));
    // Customised or interleaved layers must retain their authored transform and ordering.
    const roadStart=visibleLayers.indexOf(roadLayers[0]);
    const sharedRoad=view.story?.passengerView && roadLayers.length && roadLayers.every((l,i)=>visibleLayers[roadStart+i]===l && l.fit==='stretch'
      && !l.x && !l.y && (l.scale??1)===1 && (l.brightness??1)===1 && !l.darken && (l.contrast??1)===1 && (l.saturation??1)===1);
    const grid=Number(scene.gridSize)||64;
    const road=w.ZargotaStoryWagonMotion?.roadView?.(world,sharedRoad?roadLayers:[],
      (Number(scene.boardWidth)||24)*grid,(Number(scene.boardHeight)||16)*grid,!!view.story?.wagonRide,!!state.forestWagonScenes?.[state.sceneId]);
    visibleLayers.forEach(function(layer){
      if(road && roadLayers.includes(layer)){
        if(layer===roadLayers[0])world.appendChild(road);
        return;
      }
      if(layer.id==='linin-coach-leather'){mountCoachShade(world,layer,'leather');return;}
      if(layer.id==='linin-coach-linen'){mountCoachShade(coachDoor||world,layer,'linen');return;}
      if(layer.id==='linin-coach-lantern'){mountCoachLantern(world);return;}
      const roadView=layer.panWidth>0 && /\/country-(sky|clouds|ridge|meadow|copse|verge)\.webp$/.test(layer.image);
      var img=element('img','zg-story-map-layer');
      img.src=layer.id==='linin-coach-cabin'?layer.image.replace(/cabin\.png$/,'fixed-saloon.webp')
        :roadView?layer.image.replace('/country-','/view-'):layer.image;
      img.alt='';img.draggable=false;img.style.objectFit=layer.fit==='stretch'?'fill':layer.fit==='contain'?'contain':'cover';img.style.transform='translate('+(layer.x||0)+'%,'+(layer.y||0)+'%) scale('+(layer.scale||1)+')';img.style.opacity=layer.opacity==null?1:layer.opacity;
      const brightness=(layer.brightness||1)*(1-(layer.darken||0)),contrast=layer.contrast||1,saturation=layer.saturation??1;
      if(brightness!==1 || contrast!==1 || saturation!==1)img.style.filter='brightness('+brightness+') contrast('+contrast+') saturate('+saturation+')';
      if(layer.id==='linin-coach-cabin'){
        coachDoor=element('div','zg-coach-door');
        const leaf=img.cloneNode(false);
        leaf.src=layer.image.replace(/cabin\.png$/,'door-leaf.webp');
        leaf.classList.add('zg-door-plate');
        coachDoor.appendChild(leaf);
        world.append(img,coachDoor);
        mountCoachProps(world);
        return;
      }
      if(coachDoor && layer.id==='linin-coach-glass'){
        const pane=img.cloneNode(false);
        pane.src=layer.image.replace('window-glass.webp','door-glass.webp');
        pane.classList.add('zg-door-plate');
        coachDoor.appendChild(pane);
        img.style.clipPath='inset(0 74% 0 0)';
      }
      if(layer.panSeconds>0 && (view.story?.wagonRide || layer.panWidth>0)){
        const strip=element('div','zg-story-window-panorama');
        strip.dataset.roadDepth=String(layer.roadDepth ?? 1);
        strip.dataset.panKey=JSON.stringify([state.sceneId,layer.id,layer.image]);
        strip.style.width=(200*Math.max(1,Number(layer.panWidth)||1))+'%';
        strip.style.setProperty('--pan-duration',Math.max(1,Number(layer.panSeconds))+'s');
        strip.classList.toggle('is-parked',!view.story?.wagonRide);
        if(layer.id?.startsWith('linin-coach-country-')){
          // Screen travel during a short exposure, proportional to the layer's scroll speed.
          const smear=Math.min(1.65,11*layer.panWidth/layer.panSeconds);
          strip.style.setProperty('--road-motion-blur',smear.toFixed(2)+'px');
        }
        strip.append(img,img.cloneNode(false));
        if(roadView){
          const viewport=element('div','zg-coach-road-viewport');
          strip.style.width=(200*layer.panWidth/.42)+'%';
          viewport.style.setProperty('--road-motion-blur',strip.style.getPropertyValue('--road-motion-blur'));
          viewport.classList.toggle('is-parked',!view.story?.wagonRide);
          viewport.appendChild(strip);
          world.appendChild(viewport);
        }else world.appendChild(strip);
        const phase=panoramaPhases.get(strip.dataset.panKey);
        if(phase){
          const animation=strip.getAnimations()[0];
          if(animation)animation.currentTime=phase;
        }
      }else world.appendChild(img);
    });
    const deskBooks = new Map();
    for (const [id, progress] of Object.entries(state.bookChoices || {})) {
      const cfg = data.nodes.find(n => n.id === id)?.objectInspection;
      if ((progress.finished || Number.isInteger(progress.deskPage)) && w.ZargotaStorySketchbook?.isLecture(cfg?.sketchbook))
        deskBooks.set(cfg.tokenId, {book:cfg.sketchbook, progress});
    }
    (view.tokens||[]).filter(function(token){return !token.hidden||(data.interactions||{})[token.id];}).forEach(function(token){var interaction=resolveInteraction((data.interactions||{})[token.id]),hero=token.id===data.heroTokenId,tokenImage=hero&&ambushPortrait(view)?ambushPortrait(view):hero&&w.ZargotaStoryOutfits?w.ZargotaStoryOutfits.tokenPortrait(data,state.character,token.image):token.image,el=button('',function(e){e.stopPropagation();if(hero||current||sequenceBusy||token.enabled===false||token.visible===false||!tokenUnlocked(token))return;if(token.pickup||token.sound||token.inspectImage||token.sceneId||token.entryId){approachWithPath(token,function(){activateObject(token);});return;}if(interaction)approachWithPath(token,function(){consumeObject(token);var active=resolveInteraction((data.interactions||{})[token.id]);if(active)startDialogue(active.main?data.entryId:active.entryId);});},'zg-story-play-token'+(hero?' is-hero':'')+(token.type==='note'?' is-hotspot':''));if(token.unmarkedLook)el.classList.add('is-unmarked-look');if(token.pickup)el.classList.add('is-secret');el.dataset.tokenId=token.id;el.dataset.baseImage=token.image||'';el.dataset.renderMode=token.renderMode||'';el.dataset.flipX=String(token.flipX===true);el.hidden=token.visible===false||!tokenUnlocked(token);el.style.opacity=token.opacity==null?1:token.opacity;if(token.type==='note'&&!token.image&&!interaction&&!(data.interactions||{})[token.id]&&token.markerVisible!==false&&(!(token.entryId&&state.completedDialogues[token.entryId])||(token.markerUntilFlag&&!state.flags[token.markerUntilFlag])||(token.keepInteractionMarker===true&&token.hideAfterInteraction!==true&&!token.pickup&&resolveInteraction({entryId:token.entryId}))))el.appendChild(element('span','zg-story-interaction','?'));el.setAttribute('aria-label',local(token,'name')+(interaction?' · '+t('Взаимодействовать','Взаємодіяти'):''));el.style.left=token.x+'%';el.style.top=token.y+'%';el.style.width=el.style.height=(token.size||64)+'px';el.style.zIndex=String(10+Math.max(0,Number(token.z)||0));if(tokenImage){var img=element('img');img.src=w.ZargotaCoachPassengerRig?.initialTexture(token.id,current,el)||tokenImage;img.style.scale=token.flipX===true?'-1 1':'1 1';img.alt='';img.draggable=false;img.style.objectPosition=hero?'37% 42%':'50% 28%';el.appendChild(img);}const deskBook=deskBooks.get(token.id);
    if(deskBook)w.ZargotaStorySketchbook.showDeskPage(el,deskBook.book,deskBook.progress);
    if(token.type==='object'){el.classList.add('is-scene-object');el.style.setProperty('--object-rotation',(Number(token.rotation)||0)+'deg');if(!interaction&&!token.entryId&&!token.pickup&&!token.inspectImage&&!token.sceneId){el.style.pointerEvents='none';el.tabIndex=-1;}}if(interaction&&interaction.markerVisible!==false&&!(token.type==='note'&&token.image)){el.appendChild(element('span','zg-story-interaction',interaction.marker||'?'));}if(token.keepInteractionMarker===true&&state.completedDialogues?.[token.entryId])el.classList.add('is-inspected');var attentionMark=el.querySelector('.zg-story-interaction');if(attentionMark&&attentionMark.textContent==='!')attentionMark.classList.add('is-attention');if(token.markerSize!=null){var badge=el.querySelector('.zg-story-interaction');if(badge){var qs=Math.max(12,Math.min(160,Number(token.markerSize)||30));badge.style.width=badge.style.height=qs+'px';badge.style.fontSize=(qs*.73)+'px';}}el.appendChild(element('span','zg-story-token-name',local(token,'name')));world.appendChild(el);});
    syncDeskInspections(world);
    if(environment){environment.scene(Object.assign({},view.story||{},{boardWidth:scene.boardWidth,boardHeight:scene.boardHeight,trafficTokens:(view.tokens||[]).filter(function(t){return t.id!==data.heroTokenId;})}),world,state.sceneId,state.flags);environment.position(state.position,state.flags);((view.story||{}).zones||[]).forEach(function(z){renderZoneMarker(z,world);});}w.ZargotaStoryWagonMotion?.mount(world,!!(view.story||{}).wagonRide,world.querySelector('.zg-coach-lantern'),world.querySelectorAll('.zg-story-window-panorama'),!!state.stoppedWagonScenes?.[state.sceneId],view.story?.passengerView?carriageSoundSpeed:null);presentPassenger(current);w.ZargotaStoryOcclusion?.render(world,Object.assign({},view,{boardWidth:scene.boardWidth,boardHeight:scene.boardHeight,gridSize:scene.gridSize}),state.flags);resize();startZoneClock();mountTokenAmbush();mountDreadEncounter();if(w.ZargotaReedsInjury){if(!reedsInjury)reedsInjury=w.ZargotaReedsInjury.create(musicMixer);reedsInjury.mount(state.sceneId,view.story?.tokenAmbush?.enabled?view.story.tokenAmbush.injury:null,world.querySelector('.zg-story-play-token.is-hero'),root);}
  }
  function mountTokenAmbush(){
    if(!w.ZargotaTokenAmbush)return;
    state.tokenAmbushProgress=state.tokenAmbushProgress||{};
    if(!tokenAmbush)tokenAmbush=w.ZargotaTokenAmbush.create({root:root,world:function(){return root.querySelector('[data-play-world]');},progress:state.tokenAmbushProgress,flags:state.flags,
      position:function(){return state.position;},destination:function(){return frame?movementDestination:null;},
      t:t,
      onGrab:function(on){
        root.classList.toggle('is-ambush-grabbed',on);
        cancelAnimationFrame(frame);frame=0;movementDestination=null;settleWalk();
        if(on){w.ZargotaStoryActors?.close();w.ZargotaStoryTravelMap?.close();reedsInjury?.hit(false);}
      },
      dragTo:function(p){
        cancelAnimationFrame(frame);frame=0;movementDestination=null;
        state.position={x:p.x,y:p.y};
        var hero=root.querySelector('.zg-story-play-token.is-hero');
        if(hero){hero.style.left=p.x+'%';hero.style.top=p.y+'%';}
        environment?.position(state.position,state.flags);
      },
      paused:function(){return !root.classList.contains('open')||!!current||sequenceBusy||introRunning||!!sceneFadeStop||w.ZargotaStoryTravelMap?.isOpen()||!!root.querySelector('.zg-story-inspection:not([hidden]),.zg-play-settings[open]')||!!document.querySelector('#zg-story-actors:not([hidden])');},
      canOccupy:function(p){var settings=scene.story||{};return !w.ZargotaStoryEnvironment.blockedZone(settings.zones,p,p,state.flags)&&pathAllowed(p,p,settings.walkable||data.walkable);},
      sound:function(src,gain){if(src&&sound)environment?.play(src,false,gain==null?.35:gain);},
      phase:function(name){
        if(name==='reveal')refreshHeroTokenPortrait();
        if(name!=='reveal'&&name!=='lunge'&&name!=='grab')return;
        if(screenFxStop)screenFxStop();
        screenFxStop=w.ZargotaStoryScreenFx?.run(root,{screenFx:{type:'shake',intensity:name==='reveal'?.3:.22,durationMs:name==='reveal'?550:300}});
      },
      music:function(event){musicMixer?.command(Object.assign({},event,{scope:'reeds-ambush'}));},stopMusic:function(){musicMixer?.stopScope('reeds-ambush');},
      lockBag:function(on){root?.classList.toggle('is-reeds-pursuit',on);var bag=root?.querySelector('.zg-story-bag-button');if(!bag)return;bag.disabled=false;bag.title=on?t('Нет времени. Нужно уходить!','Немає часу. Треба тікати!'):t('Сумка','Сумка');bag.setAttribute('aria-disabled',String(on));if(on){w.ZargotaStoryActors?.close();w.ZargotaStoryTravelMap?.close();}},
      dialogue:function(id){if(current||sequenceBusy||!id||!(data.nodes||[]).some(function(n){return n.id===id;}))return false;cancelAnimationFrame(frame);frame=0;movementDestination=null;settleWalk();startDialogue(id);return true;},
      damage:function(amount){
        if(state.dead)return false;
        cancelAnimationFrame(frame);frame=0;movementDestination=null;settleWalk();
        state.character.hp=Math.max(0,Number(state.character.hp)-Math.max(0,Number(amount)||1));renderHealth();
        if(screenFxStop)screenFxStop();
        screenFxStop=w.ZargotaStoryScreenFx?.run(root,{screenFx:{type:'shake',intensity:.7,durationMs:450}});
        if(state.character.hp>0){reedsInjury?.hit(false);return true;}
        state.dead=true;sequenceBusy=true;environment?.setSound(false);
        function showDeath(){var death=element('dialog','zg-dread-death'),title=t('Эстерос погиб','Естерос загинув');death.setAttribute('aria-label',title);
        death.append(element('p','',title),button(t('Выйти из эпизода','Вийти з епізоду'),exit));death.addEventListener('cancel',function(e){e.preventDefault();});root.append(death);death.showModal();death.querySelector('button').focus();}
        if(reedsInjury)reedsInjury.hit(true,showDeath);else showDeath();return false;
      }
    });
    tokenAmbush.mount((scene.story||{}).tokenAmbush,state.sceneId,scene);
  }
  function mountDreadEncounter(){
    if(!w.ZargotaDreadEncounter)return;
    state.dreadProgress=state.dreadProgress||{};
    if(!dreadEncounter)dreadEncounter=w.ZargotaDreadEncounter.create({root:root,world:function(){return root.querySelector('[data-play-world]');},progress:state.dreadProgress,
      threatPaused:function(){return !root.classList.contains('open')||introRunning||!!sceneFadeStop||w.ZargotaStoryTravelMap?.isOpen()||!!root.querySelector('.zg-play-settings[open]')||!!document.querySelector('#zg-story-actors:not([hidden])');},
      paused:function(){return !root.classList.contains('open')||!!current||sequenceBusy||introRunning||!!sceneFadeStop||w.ZargotaStoryTravelMap?.isOpen()||!!root.querySelector('.zg-story-inspection:not([hidden]),.zg-play-settings[open]')||!!document.querySelector('#zg-story-actors:not([hidden])');},
      lock:function(on){sequenceBusy=on;if(on){cancelAnimationFrame(frame);frame=0;settleWalk();}},
      position:function(){return state.position;},
      moving:function(){return !!frame;},
      geometry:function(){return {width:scene.boardWidth||24,height:scene.boardHeight||16,gridSize:scene.gridSize||64};},
      completed:function(){return state.completedDialogues||{};},flags:function(){return state.flags||{};},
      flag:function(id){if(id)state.flags[id]=true;},hasDialogue:function(id){return (data.nodes||[]).some(function(n){return n.id===id;});},
      cue:function(src,gain,options){
        if(!sound||!src)return null;var a=new Audio(src),active=true;
        if(options?.rate){a.playbackRate=Math.max(.65,Math.min(1.3,options.rate));a.preservesPitch=false;a.webkitPreservesPitch=false;}
        musicMixer?.register(a,'grove-cue',false,(gain||.5)*Math.max(0,Number(environment?.getVolume?.()??.6)));
        function stop(){if(!active)return;active=false;a.pause();musicMixer?.unregister(a);a.removeAttribute('src');a.load();}
        a.onended=stop;a.onerror=stop;var promise=a.play();if(promise?.catch)promise.catch(stop);return stop;
      },
      dialogue:function(id,replace){if((current&&!replace)||sequenceBusy||!(data.nodes||[]).some(function(n){return n.id===id;}))return false;cancelAnimationFrame(frame);frame=0;movementDestination=null;settleWalk();if(replace)conversationEntryId='';startDialogue(id);return true;},
      warning:function(id){var node=(data.nodes||[]).find(function(n){return n.id===id;});if(!node)return null;var speaker=w.ZargotaStoryActors?.portrait(data,node,state.character);return {text:local(node,'text'),portrait:node.showPortrait!==false?speaker?.portrait:''};},
      defeat:function(){state.dead=true;clearInterval(timer);clearTimeout(transition);timer=transition=0;if(cardGameStop){var stopGame=cardGameStop;cardGameStop=null;stopGame();}if(state.character)state.character.hp=0;renderHealth();environment?.setSound(false);},exit:exit,
      music:function(e){musicMixer?.command(e);},gain:function(v){musicMixer?.eventGain('dread',v);},duck:function(v){musicMixer?.eventDuck('dread',v);},
      ambientMix:function(v){if(v==null)musicMixer?.clearBackgroundDuck('grove');else musicMixer?.backgroundDuck('grove',v);},
      zoom:function(value){if(dreadZoom!==value){dreadZoom=value;resize();}}
    });
    dreadEncounter.mount((scene.story||{}).dreadEncounter,state.sceneId);
  }
  function mapPoint(event){var box=root.querySelector('[data-play-world]').getBoundingClientRect();return{x:(event.clientX-box.left)/box.width*100,y:(event.clientY-box.top)/box.height*100};}
  function hint(text){var h=root.querySelector('[data-play-hint]');h.textContent=text;h.style.animation='none';void h.offsetWidth;h.style.animation='';}
  function movementBlock(from,to){var encounterBlock=tokenAmbush?.block(from,to);if(encounterBlock)return encounterBlock;var settings=(w.ZargotaStoryQuests?w.ZargotaStoryQuests.gatedScene(data,scene,state.sceneId||data.startSceneId||data.activeSceneId||'',state.quests):scene).story||{},zone=w.ZargotaStoryEnvironment&&w.ZargotaStoryEnvironment.blockedZone(settings.zones,from,to,state.flags);if(zone)return local(zone,'blockedMessage')||t('Здесь нельзя пройти. Выберите другой путь.','Тут не можна пройти. Оберіть інший шлях.');if(!pathAllowed(from,to,settings.walkable||data.walkable))return local(settings,'blockedMessage')||t('Здесь нельзя пройти. Выберите другой путь.','Тут не можна пройти. Оберіть інший шлях.');return '';}
  function movementPing(point){
    var world=root.querySelector('[data-play-world]');
    world.querySelectorAll('.zg-move-ping').forEach(function(e){e.remove();});
    var ping=element('span','zg-move-ping');
    ping.setAttribute('aria-hidden','true');
    ping.style.cssText='position:absolute;pointer-events:none;z-index:20;width:22px;height:22px;margin:-11px;border:2px solid #edcf7e;border-radius:50%;box-sizing:border-box;box-shadow:0 0 9px #dfb95199,inset 0 0 6px #dfb95155;left:'+point.x+'%;top:'+point.y+'%';
    world.appendChild(ping);
    var reduced=w.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var animation=ping.animate([{opacity:.95,transform:reduced?'scale(1)':'scale(.45)'},{opacity:0,transform:reduced?'scale(1)':'scale(1.7)'}],{duration:reduced?220:480,easing:'ease-out'});
    animation.onfinish=function(){ping.remove();};
  }
  function mapClick(event){if(scene.story?.passengerView||introRunning||current||sequenceBusy||sceneFadeStop)return;var to=mapPoint(event),reason=movementBlock(state.position,to);if(reason){hint(reason);if(gameCursor)gameCursor.mark(event);return;}if(move(to))movementPing(to);}
  function dissolveHotspot(target){if(!target||target.classList.contains('is-dissolving'))return;if(matchMedia('(prefers-reduced-motion: reduce)').matches){target.hidden=true;return;}var burst=element('span','zg-hotspot-dissolve');burst.style.left=target.style.left;burst.style.top=target.style.top;for(var i=0;i<18;i++){var spark=element('i'),angle=Math.PI*2*i/18+(i%3)*.13,distance=28+(i%5)*9;spark.style.setProperty('--dx',Math.cos(angle)*distance+'px');spark.style.setProperty('--dy',Math.sin(angle)*distance+'px');spark.style.setProperty('--delay',(i%4)*22+'ms');spark.style.setProperty('--size',(3+i%4)+'px');burst.appendChild(spark);}target.disabled=true;target.classList.add('is-dissolving');target.parentNode.appendChild(burst);setTimeout(function(){target.hidden=true;burst.remove();},780);}
  function consumeObject(item){if(!item.hideAfterInteraction)return;item.visible=false;item.enabled=false;var key=(state.sceneId||data.startSceneId||data.activeSceneId||'')+':'+item.id;state.consumed=state.consumed||{};state.consumed[key]=true;root.querySelectorAll('[data-token-id],[data-zone-id]').forEach(function(e){if(e.dataset.tokenId===item.id||e.dataset.zoneId===item.id){if(item.type==='note'&&e.dataset.tokenId)dissolveHotspot(e);else e.hidden=true;}});}function activateObject(item){if(item.enabled===false||!tokenUnlocked(item)||tokenAmbush?.isGrabbing?.())return;if(item.requiresEquippedItem&&!(state.character&&state.character.inventoryItems||[]).some(function(i){return i.itemId===item.requiresEquippedItem&&i.equipped&&i.qty!==0;})){hint(local(item,'equipmentRequiredMessage')||t('Сначала наденьте нужный предмет.','Спершу спорядіть потрібний предмет.'));return;}if(item.pickup){pickupSecret(item);return;}consumeObject(item);if(item.sound&&environment){try{environment.play(item.sound);}catch(error){console.warn('Object activation audio failed',error);}}var interaction=resolveInteraction(item.entryId?{entryId:item.entryId}:(data.interactions||{})[item.id]),entryId=interaction&&(interaction.main?data.entryId:interaction.entryId);if(item.sceneId)changeScene(item.sceneId,entryId);else if(entryId)startDialogue(entryId);else if(item.inspectImage)showInspection({image:item.inspectImage});}
  function pickupSecret(token){
    if(sequenceBusy||current||introRunning||sceneFadeStop)return;
    var result=w.ZargotaStorySecrets?.collect(data,state,state.sceneId||data.activeSceneId||'',token);
    if(!result||!result.ok){hint(result&&result.reason==='owned'?t('Этот предмет уже есть в сумке.','Цей предмет уже є в сумці.'):t('Тайник не настроен или уже подобран.','Схованку не налаштовано або вже підібрано.'));return;}
    cancelAnimationFrame(frame);frame=0;settleWalk();token.hideAfterInteraction=true;consumeObject(token);renderHealth();
    var bag=root.querySelector('.zg-story-bag-button');if(bag)bag.classList.add('has-new-items');
    sequenceBusy=true;w.ZargotaStorySecrets.show(result,token.pickup,sound,function(){sequenceBusy=false;root.focus();});
  }
  function approachWithPath(zone,done){
    if(tokenAmbush?.isGrabbing?.())return;
    // The lecture desk is viewed from the seated student's perspective.
    if(state.sceneId==='scene-linin-lecture-desk'){
      cancelAnimationFrame(frame);
      frame=0;
      movementDestination=null;
      settleWalk();
      done();
      return;
    }
    if(!Array.isArray(zone.approachPath)||(!zone.sceneId&&Math.hypot(state.position.x-zone.x,state.position.y-zone.y)<=interactionRadius(zone))||!movementBlock(state.position,{x:zone.x,y:zone.y})){approach(zone,done);return;}
    var points=zone.approachPath.map(function(p){return {x:p[0],y:p[1]};});
    function lastReachable(first){
      for(var i=points.length-1;i>=first;i--)if(!movementBlock(state.position,points[i]))return i;
      return -1;
    }
    var start=lastReachable(0);
    if(start<0){approach(zone,done);return;}
    function next(){
      if(current||sequenceBusy)return;
      if(start>=points.length){approach(zone,done);return;}
      var point=points[start++],reason=movementBlock(state.position,point);
      if(reason){hint(reason);return;}
      move(point,function(){
        if(zone.approachShortcut===true){
          var reachable=lastReachable(start);
          if(reachable>=0)start=reachable;
        }
        next();
      });
    }
    next();
  }
  function approach(token,done){
    if(tokenAmbush?.isGrabbing?.())return;
    if(token.ambientMotion&&token.ambientMotion.enabled){var live=Array.from(root.querySelectorAll('[data-token-id]')).find(function(el){return el.dataset.tokenId===token.id;});if(live){token=Object.assign({},token,{x:parseFloat(live.style.left),y:parseFloat(live.style.top)});if(!Number.isFinite(token.x)||!Number.isFinite(token.y))return;live.dataset.storyHailedUntil=String(performance.now()+15000);}}
    var dx=state.position.x-token.x,dy=state.position.y-token.y,d=Math.hypot(dx,dy);if(d<=interactionRadius(token)){var nearbyBlock=movementBlock(state.position,{x:token.x,y:token.y});if(nearbyBlock){if(token.type==='note'){done();return;}hint(nearbyBlock);return;}cancelAnimationFrame(frame);frame=0;settleWalk();done();return;}var stopRadius=interactionRadius(token);var to={x:token.x+dx/d*stopRadius,y:token.y+dy/d*stopRadius};var reason=movementBlock(state.position,to);if(reason){hint(reason);return;}move(to,done);}
  function move(to,done){if(tokenAmbush?.isGrabbing?.())return;if(state.character&&Number(state.character.speed)===0){hint(t('Скорость героя равна нулю. Движение недоступно.','Швидкість героя дорівнює нулю. Рух недоступний.'));return;}var from=Object.assign({},state.position),lastMoveTime=performance.now(),moveElapsed=0,strideStart=strideDistance,reduced=matchMedia('(prefers-reduced-motion: reduce)').matches,lastStep=.3,side=1,travel=Math.hypot((to.x-from.x)*Number(scene.boardWidth||24),(to.y-from.y)*Number(scene.boardHeight||16))/100,duration=Math.max(180,Math.hypot(to.x-from.x,to.y-from.y)*38*7/Math.max(.25,Math.min(3,Number((scene.story||{}).movementSpeed)||1))/Math.max(1,Number(state.character&&state.character.speed)||7)),token=root.querySelector('[data-token-id="'+data.heroTokenId+'"]');if(!token)return;cancelAnimationFrame(frame);frame=0;movementDestination={...to};hint('');function tick(now){moveElapsed+=Math.max(0,now-lastMoveTime)*(tokenAmbush?.speedFactor?.()||1);lastMoveTime=now;var p=Math.min(1,moveElapsed/duration),nextPosition={x:from.x+(to.x-from.x)*p,y:from.y+(to.y-from.y)*p},ambushBlock=tokenAmbush?.block(state.position,nextPosition);if(ambushBlock){frame=0;movementDestination=null;settleWalk();hint(ambushBlock);return;}state.position=nextPosition;token.style.left=state.position.x+'%';token.style.top=state.position.y+'%';w.ZargotaStoryWalk.update(token,token.parentNode,scene,state.position,now,reduced,undefined,function(point){if(environment)environment.surfaceStep(point,token.parentNode,scene,reduced);});if(w.ZargotaStoryFollowers)w.ZargotaStoryFollowers.step(state.quests,scene,state.position,token.parentNode);if(fireZones()){settleWalk();return;}if(p<1)frame=requestAnimationFrame(tick);else{frame=0;movementDestination=null;settleWalk();if(done)done();}}frame=requestAnimationFrame(tick);return true;}
  function startWormDig(id){
    var game=data.minigames&&data.minigames.wormDig,spot=game&&game.enabled&&(game.encounters||[]).find(function(e){return e.startNodeId===id;});
    if(!spot||!w.ZargotaWormDig)return false;
    var attempt=w.ZargotaWormDig.prepare(game,spot,state);
    if(attempt.status!=='ready'){var next=attempt.status==='done'?spot.repeatNodeId:spot.noToolNodeId;if(next&&next!==id)startDialogue(next);else endDialogue();return true;}
    if(!conversationEntryId)conversationEntryId=id;
    clearInterval(timer);clearTimeout(transition);timer=transition=0;
    if(slidePlayback){slidePlayback.cancel();slidePlayback=null;}
    cancelAnimationFrame(frame);frame=0;settleWalk();
    sequenceBusy=true;state.nodeId=id;root.querySelector('.zg-story-dialogue').hidden=true;root.classList.remove('in-dialogue');
    var searchState=null;if(spot.groveSearch){state.groveSearch=state.groveSearch||{};searchState=state.groveSearch[spot.id]||(state.groveSearch[spot.id]={});}
    cardGameStop=w.ZargotaWormDig.open(Object.assign({},game,{outcome:attempt.outcome,groveSearch:spot.groveSearch===true,groveSearchState:searchState}),sound,function(result){
      cardGameStop=null;if(state.dead)return;sequenceBusy=false;
      if(result==='found'||result==='empty')state.flags[attempt.flag]=true;
      else conversationEntryId='';
      var next=result==='found'?spot.foundNodeId:result==='empty'?spot.emptyNodeId:spot.abortNodeId;
      if(next&&next!==id)startDialogue(next);else endDialogue();
    });return true;
  }
  function startFamilyMeal(id){
    var config=data.minigames&&data.minigames.familyMeal,core=w.ZargotaFamilyMealState;
    if(!config||!config.enabled||![config.startNodeId,config.cookingEntryNodeId,config.repeatNodeId,config.emptyRepeatNodeId].includes(id)||!core||!w.ZargotaFamilyMeal)return false;
    if(config.requiresFlag&&!state.flags[config.requiresFlag]){endDialogue();return true;}
    function outcomeNode(allocation){var key=(allocation.mother>0?'motherFed':'motherEmpty')+(allocation.self>0?'SelfFed':'SelfEmpty');var full=key+(allocation.father>0?'FatherFed':'FatherEmpty');return config.successNodeIds&&(config.successNodeIds[full]||config.successNodeIds[key])||config.successNodeId;}
    var prior=core.record(state,config);if(prior){
      var target=prior.status==='empty'?config.emptyRepeatNodeId:config.repeatNodeId||config.successNodeId;
      if(!state.flags[config.completionFlag||'home-meal-finished'])target=prior.status==='empty'?config.emptyResultNodeId:outcomeNode(prior.allocation);
      if(target===id)return false;startDialogue(target);return true;
    }
    if(id===config.repeatNodeId||id===config.emptyRepeatNodeId)return false;
    var ingredients=core.ingredients(data,state,config);
    if(!ingredients.length){startDialogue(config.emptyNodeId);return true;}
    if(id===config.cookingEntryNodeId){startDialogue(ingredients.some(function(item){return item.itemId==='esteros-food-roots';})&&config.cookingRootsNodeId?config.cookingRootsNodeId:config.cookingNodeId);return true;}
    if(!conversationEntryId)conversationEntryId=id;
    clearInterval(timer);clearTimeout(transition);timer=transition=0;
    if(slidePlayback){slidePlayback.cancel();slidePlayback=null;}
    cancelAnimationFrame(frame);frame=0;settleWalk();showInspection(null);
    sequenceBusy=true;state.nodeId=id;current=null;
    root.querySelector('.zg-story-dialogue').hidden=true;root.classList.remove('in-dialogue');
    cardGameStop=w.ZargotaFamilyMeal.open({parent:root,lang:uk()?'uk':'ru',sound:sound,ingredients:ingredients,shares:config.shares||6},function(result){
      cardGameStop=null;sequenceBusy=false;
      if(result.status==='confirmed'&&core.commit(data,state,config,ingredients,result.allocation,result.toppings)){
        renderHealth();renderWorld();resize();startDialogue(outcomeNode(result.allocation));
      }else{conversationEntryId='';endDialogue();}
    });return true;
  }
  function startDialogue(id,arrived,covered){if(toyRevealStop&&current?.id===id)return;stopToyReveal();if((data.nodes||[]).find(function(n){return n.id===id;})?.encounterLook&&dreadEncounter?.openLook())return;if(!covered&&root&&w.ZargotaStoryBlink){var leavingImage=root.querySelector('.zg-story-inspection:not([hidden])'),nextNode=(data.nodes||[]).find(function(n){return n.id===id;});if(nextNode&&w.ZargotaStoryBranch)nextNode=w.ZargotaStoryBranch.resolve(data,nextNode);if(leavingImage&&nextNode&&!nextNode.image&&!w.ZargotaStoryBlink.busy()){if(w.ZargotaStoryBlink.run(function(){startDialogue(id,arrived,true);}))return;}}var route=(data.nodes||[]).find(function(n){return n.id===id;})?.repeatRoutes?.find(function(r){return state.flags[r.requires]&&(data.nodes||[]).some(function(n){return n.id===r.to;});});if(route)id=route.to;if(startToyBoard(id))return;if(startFamilyMeal(id))return;if(startWormDig(id))return;var shell=data.minigames&&data.minigames.shellCrack,shellSpot=shell&&shell.enabled&&(shell.encounters||[]).find(function(e){return e.startNodeId===id;});if(shellSpot&&w.ZargotaShellCrack){
      if(shell.collectBeforeCrack&&!shellSpot.directCrack&&shellSpot.inventoryItemId){collectShell(shellSpot,id);return;}
      playShell(shellSpot,false);return;
    }var rootGame=data.minigames&&data.minigames.rootPull;if(rootGame&&rootGame.enabled&&rootGame.startNodeId===id&&w.ZargotaRootPull){var won=rootGame.successFlag||'root-pull-won',broken=rootGame.failureFlag||'root-pull-broken';if(state.flags[won]){var again=rootGame.repeatNodeId||rootGame.successNodeId;if(again&&again!==id){startDialogue(again);return;}}if(state.flags[broken]){var failedAgain=rootGame.failureRepeatNodeId||rootGame.failureNodeId;if(failedAgain&&failedAgain!==id){startDialogue(failedAgain);return;}}if(!conversationEntryId)conversationEntryId=id;sequenceBusy=true;root.querySelector('.zg-story-dialogue').hidden=true;root.classList.remove('in-dialogue');cardGameStop=w.ZargotaRootPull.open(rootGame,sound,function(result){cardGameStop=null;sequenceBusy=false;if(result==='success')state.flags[won]=true;if(result==='failed')state.flags[broken]=true;if(result==='aborted')conversationEntryId='';var target=result==='success'?rootGame.successNodeId:result==='failed'?rootGame.failureNodeId:rootGame.abortNodeId;if(target&&target!==id)startDialogue(target);else{endDialogue();}});return;}var snake=data.minigames&&data.minigames.snakeReach;if(snake&&snake.enabled&&snake.startNodeId===id&&w.ZargotaSnakeReach){if(state.flags[snake.successFlag||'snake-eggs-won']){startDialogue(snake.repeatNodeId||snake.successNodeId);return;}sequenceBusy=true;root.querySelector('.zg-story-dialogue').hidden=true;root.classList.remove('in-dialogue');cardGameStop=w.ZargotaSnakeReach.open(snake,sound,function(result){cardGameStop=null;sequenceBusy=false;if(result==='success')state.flags[snake.successFlag||'snake-eggs-won']=true;var target=result==='success'?snake.successNodeId:result==='failed'?snake.failureNodeId:snake.abortNodeId;if(target)startDialogue(target);else{endDialogue();}});return;}if(w.ZargotaStorySideQuests)id=w.ZargotaStorySideQuests.route(data,state,id);if(!conversationEntryId)conversationEntryId=id;if(screenFxStop){screenFxStop();screenFxStop=null;}if(current)previousLine=local(current,'text');if(slidePlayback){slidePlayback.cancel();slidePlayback=null;}
    if(cameraEventStop){cameraEventStop();cameraEventStop=null;}
var entering=(data.nodes||[]).find(function(n){return n.id===id;});
    if(!arrived && entering?.stopWagon && scene.story?.passengerView)setWagonStopped(true);
    if(!arrived&&entering&&entering.beforeWorldActions&&entering.beforeWorldActions.length){showInspection(null);runWorldActions(entering.beforeWorldActions,function(){if(entering.beforeActions&&entering.beforeActions.length){sequenceBusy=true;w.ZargotaStorySequence.run(entering.beforeActions,scene,root.querySelector('[data-play-world]'),function(){sequenceBusy=false;startDialogue(id,true);});}else startDialogue(id,true);});return;}if(!arrived&&entering&&entering.beforeActions&&entering.beforeActions.length&&w.ZargotaStorySequence){cancelAnimationFrame(frame);frame=0;settleWalk();sequenceBusy=true;w.ZargotaStorySequence.run(entering.beforeActions,scene,root.querySelector('[data-play-world]'),function(){sequenceBusy=false;startDialogue(id,true);});return;}
    // Keep the room covered before the first epilogue image is revealed.
    if(entering?.toyEpilogue)root.classList.add('is-toy-epilogue');
    if(entering?.toySilentEnding){
      clearInterval(timer);clearTimeout(transition);timer=0;stopToyTalk();current=entering;state.nodeId=id;sequenceBusy=true;
      var endingPane=root.querySelector('.zg-story-dialogue');root.classList.add('is-toy-silent-ending');
      transition=setTimeout(function(){endingPane.hidden=true;root.classList.remove('in-dialogue');showInspection(entering);transition=setTimeout(function(){root.classList.add('is-toy-black-transition');toyEndingMusic?.fade(3000);transition=setTimeout(function(){transition=0;root.classList.remove('is-toy-silent-ending');sequenceBusy=false;startDialogue(entering.links[0].to,true,true);},3000);},6500);},900);return;
    }
    if(entering?.toyBlackNarration){root.classList.add('is-toy-black-narration');if(entering.id==='home-toy-epilogue-loss'){musicMixer?.setSound(sound);musicMixer?.command({action:'play',sound:w.ZargotaToyEpilogue.OPENING_MUSIC,volume:.2,fadeInMs:3000,scope:'epilogue'});}}
    showInspection(w.ZargotaStoryBranch?w.ZargotaStoryBranch.resolve(data,(data.nodes||[]).find(function(n){return n.id===id;})):(data.nodes||[]).find(function(n){return n.id===id;}));
    if(entering?.stopWagon)setWagonStopped(!(arrived && entering.resumeAfterPassengerExit));
    closeBoardingShades(entering);
    clearInterval(timer);clearTimeout(transition);current=(data.nodes||[]).find(function(n){return n.id===id;});if(!current){endDialogue();return;}root.focus({preventScroll:true});if(w.ZargotaStoryBranch)current=w.ZargotaStoryBranch.resolve(data,current);state.nodeId=id;readingBlock++;if(w.ZargotaStoryScreenFx)screenFxStop=w.ZargotaStoryScreenFx.run(root,current);if(current.cameraEvent&&current.cameraEvent.enabled){cameraReturn=current.cameraEvent.returnToHero!==false;cameraEventStop=w.ZargotaStoryCameraEvents.run(current.cameraEvent,scene,root.querySelector('[data-play-world]'),state.position,{x:cameraX,y:cameraY},function(c){cameraX=c.x;cameraY=c.y;resize();});}if(current.damage)takeStoryDamage(current.damage);if(current.objective&&!(data.quests||[]).length){state.objective=current.objective;state.objectiveUk=current.objectiveUk;root.querySelector('[data-play-objective]').textContent=questLabel('□ ',local(current,'objective'));}if(environment&&current.sound)environment.play(current.sound);if(current.effect)state.flags[current.effect]=true;if(state.visited.indexOf(id)<0)state.visited.push(id);if (objectLift && isLecture(current)) {
      // The first spoken line belongs to the first visible spread.
      timer = transition = 0;
      root.querySelector('.zg-story-dialogue').hidden = true;
    } else {
      slidePlayback=w.ZargotaStoryPages.playback(Object.assign({},current),root.querySelector('.zg-story-dialogue-body'),drawDialogue);var startPage=data.testDialogueId===id?Math.max(0,Number(data.testDialoguePage)||0):0;if(data.testDialogueId===id){delete data.testDialogueId;delete data.testDialoguePage;}slidePlayback.start(startPage);
    }
    if(w.ZargotaStoryDialogueLayout)w.ZargotaStoryDialogueLayout.fit(root,root.querySelector(".zg-story-dialogue"),data,(data.nodes||[]).find(function(n){return n.id===id;}));
  }
  function mountLivePageTools(panel){
    var meta=current&&liveTextPages.get(current);if(!liveTextEnabled||!liveTextSave||!meta||current?.bookReading){w.ZargotaLivePageEditor?.unmount(panel);return;}
    w.ZargotaLivePageEditor?.mount(panel,data,{nodeId:meta.id,pageIndex:meta.index},function(edit){
      if(!finishTextEdit(false)||!liveTextSave(edit))return false;
      [data,initialData].forEach(function(p){w.ZargotaLivePageEditor.apply(p,edit);});
      if(edit.operation==='pageSettings'){
        var updated=w.ZargotaStoryPages.pages(data.nodes.find(function(n){return n.id===meta.id;}));
        readingHistory.forEach(function(entry){var m=liveTextPages.get(entry.page);if(m&&m.id===meta.id&&updated[m.index])Object.assign(entry.page,updated[m.index]);});
      }
      if(edit.operation==='insertPage')readingHistory.forEach(function(entry){var m=liveTextPages.get(entry.page);if(m&&m.id===meta.id&&m.index>meta.index)m.index++;});
      return true;
    },function(at,inserted){
      var n=data.nodes.find(function(n){return n.id===meta.id;}),p=w.ZargotaStoryPages.pages(n)[at];
      liveTextPages.set(p,{id:meta.id,index:at,block:meta.block});
      if(slidePlayback&&state.nodeId===meta.id){readingReplay=true;slidePlayback.refresh(n,at,function(page){if(!inserted)completedPageActions.add(page);});readingReplay=false;}else{if(!inserted)completedPageActions.add(p);readingReplay=true;drawDialogue(p);readingReplay=false;}
      // Replacing the visible snapshot keeps review from replaying world actions.
      if(readingCursor>=0)readingHistory[readingCursor].page=current;
      if(inserted)beginTextEdit();
    });
  }
  function drawDialogue(page){if(!finishTextEdit(false))return;if(!liveTextPages.has(page))liveTextPages.set(page,{id:state.nodeId,index:slidePlayback?slidePlayback.index():0,block:readingBlock});var revisiting=false;
    if(!readingReplay){
      var meta=liveTextPages.get(page),seen=-1;
      for(var i=readingHistory.length-1;i>=0;i--){var m=liveTextPages.get(readingHistory[i].page);if(m&&m.block===meta.block&&m.id===meta.id&&m.index===meta.index){seen=i;break;}}
      if(seen>=0){revisiting=true;readingCursor=seen;if(completedPageActions.has(readingHistory[seen].page))completedPageActions.add(page);readingHistory[seen].page=page;}
      else{var at=readingHistory.findIndex(function(entry){var m=liveTextPages.get(entry.page);return m&&m.block===meta.block&&m.id===meta.id&&m.index>meta.index;});if(at<0)at=readingHistory.length;readingHistory.splice(at,0,{page:page,context:previousLine});readingCursor=at;}
    }
    if(current?.coachWindowRequest)markCoachWindows(false);
    const seatedSpeaker=page.speaker==='lin-in-goblin-friend' && scene.story?.passengerView &&
      root.querySelector('[data-token-id="linin-coach-boblin-passenger"]:not([hidden])');
    presentPassenger(page);
    stopToyTalk();root.classList.toggle('is-toy-epilogue',!!page.toyEpilogue);root.classList.toggle('is-toy-story',!!page.toyDialogue);if(!readingReplay&&!revisiting&&page.toyDialogue&&/^esteros-toy-/.test(page.speaker||''))toyTalkStop=w.ZargotaToyAudio?.talk(page.speaker.endsWith('knight')?'knight':'wizard',sound)||null;showInspection(page);if(!readingReplay&&!revisiting&&page.musicEvent&&musicMixer)musicMixer.command(page.musicEvent);clearInterval(timer);timer=0;current=page;var panel=root.querySelector('.zg-story-dialogue'),speaker=w.ZargotaStoryActors?w.ZargotaStoryActors.portrait(data,current,state.character):(data.speakers||{})[current.speaker],portrait=panel.querySelector('img'),portraitFrame=panel.querySelector('.zg-story-speaker-frame'),hasPortrait=!seatedSpeaker&&current.showPortrait!==false&&!!(speaker&&speaker.portrait);var presentation=data.presentation||(scene.story||{}).presentation||{};root.dataset.backdrop=presentation.backdrop||'brush';root.dataset.portraitShape=presentation.shape||'oval';root.dataset.portraitBorder=String(!!presentation.border);panel.hidden=false;panel.dataset.speaker=current.speaker||'';root.classList.add('in-dialogue');w.ZargotaStoryHud.apply(root,data);portrait.hidden=!hasPortrait;portraitFrame.hidden=!hasPortrait;portrait.dataset.speaker=current.speaker||'';if(speaker){portraitFrame.style.setProperty('--portrait-size',Math.max(.6,Math.min(1.4,Number(speaker.frameSize)||1)));portraitFrame.style.setProperty('--portrait-core',(100-Math.max(0,Math.min(80,speaker.softEdge==null?(data.presentation||(scene.story||{}).presentation||{}).softEdge==null?43:(data.presentation||(scene.story||{}).presentation||{}).softEdge:Number(speaker.softEdge))))+'%');if(speaker.portrait){
      const animated=speaker.animatedPortrait && !readingReplay && !revisiting && !w.matchMedia('(prefers-reduced-motion: reduce)').matches;
      portrait.src=animated?speaker.animatedPortrait:speaker.portrait;
    }else portrait.removeAttribute('src');portrait.alt=w.ZargotaStoryActors.displayName(speaker);portrait.style.objectPosition=speaker.position||'center';portrait.style.setProperty('--zg-story-portrait-origin',speaker.position||'center');portrait.style.setProperty('--zg-story-portrait-zoom',String(Math.max(1,Number(speaker.zoom)||1)));}panel.querySelector('.zg-story-speaker-name').textContent=speaker?w.ZargotaStoryActors.displayName(speaker):current.speaker||'';if(w.ZargotaStoryPresentation)w.ZargotaStoryPresentation.apply(root,panel,speaker,w.ZargotaStoryPresentation.resolve(Object.assign({},data,{scene:scene}),current));var context=panel.querySelector('.zg-choice-context');if(!context){context=element('p','zg-choice-context');panel.querySelector('.zg-story-line').before(context);}context.textContent='';context.hidden=!context.textContent;panel.dataset.kind=current.kind||'dialogue';let keys=panel.querySelector('.zg-dialogue-keys');
    if(seatedSpeaker)panel.dataset.reservePortrait='false';
    if(!keys){keys=element('div','zg-dialogue-keys');panel.querySelector('.zg-story-dialogue-body').appendChild(keys);}
    keys.textContent=isLecture(current)
      ? t('Клик / Пробел · дальше   ← · предыдущая реплика','Клік / Пробіл · далі   ← · попередня репліка')
      : t('Пробел / → · дальше   ← / Backspace · назад   S · пропустить блок','Пробіл / → · далі   ← / Backspace · назад   S · пропустити блок');
    fullText=w.ZargotaCardEconomy?w.ZargotaCardEconomy.format(local(current,'text'),data,state):local(current,'text');textIndex=0;panel.querySelector('.zg-story-line').textContent='';panel.querySelector('.zg-story-answers').replaceChildren();hint('');panel.classList.add('speaking');var line=panel.querySelector('.zg-story-line');line.dataset.animation=current.textAnimation||'typewriter';line.style.animation='none';void line.offsetWidth;line.style.animation='';mountLivePageTools(panel);var chars=Array.from(fullText);if((current.textAnimation&&current.textAnimation!=='typewriter')||!chars.length||matchMedia('(prefers-reduced-motion: reduce)').matches){reveal();return;}timer=setInterval(function(){textIndex++;panel.querySelector('.zg-story-line').textContent=chars.slice(0,textIndex).join('');if(textIndex%3===0&&/\S/.test(chars[textIndex-1]||''))blip();if(textIndex>=chars.length)reveal();},1000/Math.max(5,Math.min(100,Number(current.textSpeed)||37)));
  }
  var readingHistory=[],readingCursor=-1,readingReplay=false,readingBlock=0,completedPageActions=new WeakSet();
  function historyPage(index){if(index<0||index>=readingHistory.length)return false;if(slidePlayback)slidePlayback.pause();readingCursor=index;var meta=liveTextPages.get(readingHistory[index].page);if(slidePlayback&&meta&&meta.block===readingBlock&&meta.id===state.nodeId)slidePlayback.sync(meta.index);var nav=root.querySelector('.zg-dialogue-page-nav');if(nav&&meta&&(meta.id!==state.nodeId||meta.block!==readingBlock))nav.hidden=true;readingReplay=true;previousLine=readingHistory[index].context;showInspection(readingHistory[index].page);drawDialogue(readingHistory[index].page);readingReplay=false;if(w.ZargotaStoryDialogueLayout)w.ZargotaStoryDialogueLayout.fit(root,root.querySelector('.zg-story-dialogue'),data,(data.nodes||[]).find(function(n){return n.id===current.id;}));return true;}
  function backReading(){if(objectLift?.backBookReading?.())return;var meta=current&&liveTextPages.get(current);if(slidePlayback&&meta&&meta.block===readingBlock&&meta.id===state.nodeId&&meta.index>0){slidePlayback.sync(meta.index);slidePlayback.back();return;}historyPage(readingCursor-1);}
  function advanceReading(){if(timer&&current?.bookReading){reveal();return;}if(objectLift?.nextBookReading?.())return;if(readingCursor<readingHistory.length-1){historyPage(readingCursor+1);return;}if(timer){reveal();return;}if(slidePlayback&&slidePlayback.next())return;var answers=root.querySelectorAll('.zg-story-answers button');if(answers.length===1)answers[0].click();}
  function skipReading(){if(isLecture(current)){advanceReading();return;}if(objectLift?.nextBookReading?.())return;if(readingCursor<readingHistory.length-1)historyPage(readingHistory.length-1);if(slidePlayback)slidePlayback.last();reveal();var answers=root.querySelectorAll('.zg-story-answers button');if(answers.length===1)answers[0].click();}
  function reveal(){if(!current||liveTextEdit)return;clearInterval(timer);timer=0;root.querySelector('.zg-story-line').textContent=fullText;root.querySelector('.zg-story-dialogue').classList.remove('speaking');if(readingCursor<readingHistory.length-1)return;if(current.afterPageActions&&current.afterPageActions.length&&!completedPageActions.has(current)){var page=current;completedPageActions.add(page);runWorldActions(page.afterPageActions,function(){if(current!==page)return;root.querySelector(".zg-story-dialogue").hidden=false;root.classList.add("in-dialogue");w.ZargotaStoryHud.apply(root,data);if(!slidePlayback||slidePlayback.complete())renderAnswers();});return;}if(!slidePlayback||slidePlayback.complete())renderAnswers();}
  function isLecture(node) {
    return w.ZargotaStorySketchbook?.isLecture(node?.objectInspection?.sketchbook);
  }
  // Each print has a different pose. Anchor the eyes within the existing dialogue frame.
  const lecturePortraitDirectory = 'assets/stories/portraits/Portraits/ChatGPT Image 9 сент. 2026 г., ';
  const lecturePortraitFrames = new Map([
    [lecturePortraitDirectory + '21_32_14 (4).png', {zoom:1.22, cropX:27, cropY:3}],
    [lecturePortraitDirectory + '21_32_35 (4).png', {zoom:1.17, cropX:82, cropY:0}],
    [lecturePortraitDirectory + '21_32_52.png',     {zoom:1.17, cropX:91, cropY:0}]
  ]);
  function playLectureSpread(node, passages, onBeat) {
    if (objectLift?.nodeId !== node.id || !passages.length) return;
    slidePlayback?.cancel();
    const panel = root.querySelector('.zg-story-dialogue');
    const block = Object.assign({}, node, passages[0], {
      kind: 'dialogue', bookReading: true, typingSound: 'off', firstShowPortrait: passages[0].showPortrait,
      slides: passages.slice(1)
    });
    // Warm the portraits while the current speaker is still on screen.
    const portraits = new Map();
    for (const beat of passages) {
      const src = w.ZargotaStoryActors.portrait(data, beat, state.character).portrait;
      if (!src || portraits.has(src)) continue;
      const image = new Image();
      image.src = src;
      portraits.set(src, image);
      image.decode().catch(() => {});
    }
    slidePlayback = w.ZargotaStoryPages.playback(block, panel.querySelector('.zg-story-dialogue-body'), line => {
      onBeat(slidePlayback.index());
      if (line.speaker === 'lin-in' && line.portraitOverride == null && !line.portraitFrame) {
        const portrait = w.ZargotaStoryActors.portrait(data, line, state.character).portrait;
        const frame = lecturePortraitFrames.get(portrait);
        if (frame) line = Object.assign({}, line, {portraitFrame:frame});
      }
      const src = w.ZargotaStoryActors.portrait(data, line, state.character).portrait;
      const previous = panel.querySelector('.zg-story-speaker-frame img');
      if (src && previous.getAttribute('src') !== src) {
        // Reassigning a visible img.src can leave the last speaker painted until decode.
        const incoming = portraits.get(src) || new Image();
        incoming.className = previous.className;
        if (!incoming.getAttribute('src')) incoming.src = src;
        previous.replaceWith(incoming);
      }
      const wasReplaying = readingReplay;
      readingReplay = true;
      try { drawDialogue(line); } finally { readingReplay = wasReplaying; }
    });
    slidePlayback.start(0);
    w.ZargotaStoryDialogueLayout?.fit(root, panel, data, block);
  }
  function completeBook(){
    if(!objectLift || !current?.objectInspection?.sketchbook || transition || sequenceBusy)return;
    const closeLink=(current.links||[]).find(link=>(!link.to || link.id===current.objectInspection.closeLinkId) && !link.sceneId && available(link,state) && validDestination(data,link));
    const next=closeLink && choose(data,state,current.id,closeLink.id);
    const progress = isLecture(current) && state.bookChoices[current.id];
    if (progress) {
      slidePlayback?.cancel(); slidePlayback=null;
      root.querySelector('.zg-story-dialogue').hidden=true;
    }
    finishNode(function(){
      if (progress) progress.finished = true;
      if (next?.to) startDialogue(next.to,true,true);
      else endDialogue();
    },closeLink);
  }
  function renderAnswers(){var host=root.querySelector('.zg-story-answers');if(toyRevealStop&&current?.id===data.minigames?.strawStory?.choiceNodeId&&host.querySelector('[data-toy-role]'))return;host.replaceChildren();
    if(current?.coachWindowRequest && !state.flags[current.id+':opened-windows'] && scene.story?.passengerView){
      if(root.querySelector('.zg-coach-shade[aria-pressed="true"]')){
        markCoachWindows(true);
        return;
      }
      if(root.querySelector('.zg-coach-shade')){
        const page=current;
        state.flags[page.id+':opened-windows']=true;
        queueMicrotask(()=>{
          if(current===page && !transition && readingCursor===readingHistory.length-1)
            host.querySelector('button:only-child')?.click();
        });
      }
    }
    host.classList.toggle('zg-lecture-turn', !!objectLift && isLecture(current));
    if (objectLift && isLecture(current)) {
      host.classList.remove('is-single-advance');
      objectLift.appendBookAnswers(host);
      return;
    }
    objectLift?.appendBookAnswers?.(host);var links=(current.links||[]).filter(function(link){return available(link,state)&&validDestination(data,link);});var choice=current.kind==='choice'&&links.length>0||links.length>1;host.classList.toggle('is-single-advance',!choice&&!host.children.length&&!links.some(link=>link.showLabel));if(!links.length){host.appendChild(button(t('Завершить разговор','Завершити розмову'),function(){finishNode(function(){endDialogue();});}));return;}links.forEach(function(link){var answer=button(local(link,'label')||t('Продолжить →','Продовжити →'),function(){if(transition)return;if(link.sceneId&&link.sceneId!==state.sceneId&&dreadEncounter?.requestDeparture&&!dreadEncounter.requestDeparture())return;var next=choose(data,state,current.id,link.id);if(!next)return;host.querySelectorAll('button').forEach(function(b){b.disabled=true;});transition=setTimeout(function(){transition=0;finishNode(function(){if(environment&&next.sound)environment.play(next.sound);if(link.openTravelMap){endDialogue();openTravelMap(link.openTravelMap);}else if(next.sceneId)changeScene(next.sceneId,next.to,null,false,next.directPassage);else startDialogue(next.to);},link);},next.delayMs);},(choice?'is-choice':'')+(link.minigameExit?' zg-minigame-exit':''));host.appendChild(answer);var toyRole=toyLinkRole(data,current.id,link);if(toyRole)answer.dataset.toyRole=toyRole;if(liveTextEnabled&&liveTextSave){var meta=liveTextPages.get(current),nodeId=meta?meta.id:current.id;w.ZargotaLivePageEditor?.answer(root.querySelector('.zg-story-dialogue'),answer,nodeId,link,(current.links||[]).indexOf(link),function(edit){if(!liveTextSave(edit))return false;[data,initialData].forEach(function(p){var node=p.nodes.find(function(n){return n.id===edit.nodeId;}),target=node?.links?.find(function(l,i){return edit.linkId!=null?l.id===edit.linkId:i===edit.linkIndex;});if(target)target[edit.field]=edit.value;});return true;},renderAnswers);}});mountToyRoleReveal(host);}
  function presentItemReward(reward,action,next){if(!w.ZargotaStorySecrets){next();return;}w.ZargotaStorySecrets.show(reward,{image:action.pickupImage||reward.item.inspectImage,sound:action.pickupSound||false,volume:action.pickupVolume??.5,title:action.pickupTitle,titleUk:action.pickupTitleUk,button:action.pickupButton,buttonUk:action.pickupButtonUk},sound,next);return function(){w.ZargotaStorySecrets.close();};}
  function runWorldActions(actions,done){if(!actions||!actions.length){done();return;}sequenceBusy=true;root.querySelector('.zg-story-dialogue').hidden=true;root.classList.remove('in-dialogue');if(questActionStop)questActionStop();questActionStop=w.ZargotaStoryQuestActions.run(actions,{coachForestRide,coachStop,passengerExit:passengerExit,presentItem:presentItemReward,inspectTravelMap:function(id,next){var item=w.ZargotaStoryItems.list(data).find(function(i){return i.itemId===id;});var opened=w.ZargotaStoryTravelMap?.open(item&&item.travelMap,data.scenes||[],function(){return false;},sound,{inspect:true,onClose:next});if(!opened)next();return function(){w.ZargotaStoryTravelMap?.close();};},giveItem:function(id,qty,equip,actionId,updateExisting){state.receivedItemActions=state.receivedItemActions||{};if(actionId&&state.receivedItemActions[actionId])return;var item=w.ZargotaStoryItems.list(data).find(function(i){return i.itemId===id;});if(!item){hint(t('Предмет не найден: ','Предмет не знайдено: ')+id);return;}var result=w.ZargotaStoryItems.award(state.character,item,qty,equip,updateExisting);state.character=result.character;if(actionId)state.receivedItemActions[actionId]=true;if(result.received||result.updated){if(w.ZargotaStoryActors)w.ZargotaStoryActors.close();var bag=root.querySelector('.zg-story-bag-button');if(bag){bag.classList.add('has-new-items');bag.setAttribute('aria-label',t('Сумка · новый предмет','Сумка · новий предмет'));bag.title=t('В сумке новый предмет','У сумці новий предмет');}}if(equip&&!result.equipped)hint(t('Предмет получен, но экипировать его не удалось. Проверьте слот в сумке.','Предмет отримано, але спорядити його не вдалося. Перевірте комірку в сумці.'));renderHealth();return {received:result.received||result.updated,item:item,qty:item.stackable===false?1:Math.max(1,Number(qty)||1)};},timeline:function(id,next){var sequence=(data.timelines||[]).find(function(s){return s.id===id;});if(!sequence){hint(t('Таймлайн не найден','Таймлайн не знайдено'));next();return;}if(musicMixer)musicMixer.setSound(false);var stop=w.ZargotaStoryTimeline.play(sequence,data,function(){if(musicMixer)musicMixer.setSound(sound);next();});return function(){stop();if(musicMixer)musicMixer.setSound(sound);};},state:state.quests,root:root,records:data.scenes||[],sceneId:function(){return state.sceneId||data.activeSceneId||'';},view:function(record){return w.ZargotaStoryQuests.gatedScene(data,!record||record.id===state.sceneId?scene:record.scene,record?record.id:state.sceneId,state.quests);},world:function(){return root.querySelector('[data-play-world]');},position:function(){return state.position;},heroTokenId:data.heroTokenId,updatePosition:function(point){state.position={x:point.x,y:point.y};},redraw:function(){var x=cameraX,y=cameraY;renderWorld();cameraX=x;cameraY=y;resize();},music:function(event){if(musicMixer)musicMixer.command(event);},sound:function(src,gain){if(!questAudio){questAudio=w.ZargotaStoryEnvironment.create(function(){},musicMixer);questAudio.setSound(sound);}return questAudio.play(src,false,gain);}},function(){
      function finish(){sequenceBusy=false;done();}
      // The wheels stop on schedule. Arrival dialogue waits for the bag, book, map or lamp.
      if(coachCruising && actions.some(action=>action.type==='coachForestRide')){
        pendingCoachArrival=finish;
        resumeCoachArrival();
      }else finish();
    });}
  function renderQuests(){renderSideQuests();if(!state||!state.quests||!(data.quests||[]).length)return;var q=data.quests.find(function(q){return q.id===state.quests.active;})||data.quests.find(function(q){return q.id===state.quests.done[state.quests.done.length-1];});if(q){q=w.ZargotaStoryQuests.display?w.ZargotaStoryQuests.display(q,state):q;root.querySelector('[data-play-title]').textContent=questLabel('✧ ',local(q,'title'));root.querySelector('[data-play-objective]').textContent=questLabel(state.quests.active?'□ ':'✓ ',local(q,'objective'));}}function finishNodeActions(done){if(objectLift){if(sequenceBusy)return;sequenceBusy=true;var lifted=objectLift;lifted.close(function(){objectLift=null;sequenceBusy=false;finishNodeActions(done);});return;}var meal=data.minigames&&data.minigames.familyMeal;if(meal&&meal.enabled&&current&&current.id===meal.emptyResultNodeId)w.ZargotaFamilyMealState?.leaveEmpty(data,state,meal);if(w.ZargotaStorySideQuests&&current){w.ZargotaStorySideQuests.complete(data,state,current.id);renderSideQuests();}var originalDone=done;done=function(){if(w.ZargotaStoryQuests&&current){var q=w.ZargotaStoryQuests.complete(data,state.quests,current.id);if(q){if(q.flag)state.flags[q.flag]=true;var x=cameraX,y=cameraY;renderWorld();cameraX=x;cameraY=y;resize();if(w.ZargotaStoryQuestActions&&w.ZargotaStoryQuestActions.list(q).length){sequenceBusy=true;root.querySelector('.zg-story-dialogue').hidden=true;showInspection(null);if(questActionStop)questActionStop();questActionStop=w.ZargotaStoryQuestActions.run(w.ZargotaStoryQuestActions.list(q),{presentItem:presentItemReward,giveItem:function(id,qty,equip,actionId,updateExisting){var item=w.ZargotaStoryItems.list(data).find(function(i){return i.itemId===id;});if(!item)return;var result=w.ZargotaStoryItems.award(state.character,item,qty,!!equip,updateExisting);state.character=result.character;return {received:result.received||result.updated,item:item,qty:item.stackable===false?1:Math.max(1,Number(qty)||1)};},state:state.quests,root:root,records:data.scenes||[],sceneId:function(){return state.sceneId||data.activeSceneId||'';},view:function(record){return w.ZargotaStoryQuests.gatedScene(data,!record||record.id===state.sceneId?scene:record.scene,record?record.id:state.sceneId,state.quests);},world:function(){return root.querySelector('[data-play-world]');},position:function(){return state.position;},heroTokenId:data.heroTokenId,updatePosition:function(point){state.position={x:point.x,y:point.y};},redraw:function(){var x=cameraX,y=cameraY;renderWorld();cameraX=x;cameraY=y;resize();},music:function(event){if(musicMixer)musicMixer.command(event);},sound:function(src,gain){if(!questAudio){questAudio=w.ZargotaStoryEnvironment.create(function(){},musicMixer);questAudio.setSound(sound);}return questAudio.play(src,false,gain);}},function(){sequenceBusy=false;originalDone();});return;}}}originalDone();};var questDone=done;done=function(){runWorldActions(current&&current.afterWorldActions,questDone);};if(introRunning||sequenceBusy)return;var node=current;if(node&&node.afterActions&&node.afterActions.length&&w.ZargotaStorySequence){sequenceBusy=true;root.querySelector('.zg-story-dialogue').hidden=true;root.classList.remove('in-dialogue');w.ZargotaStoryHud.apply(root,data);showInspection(null);w.ZargotaStorySequence.run(node.afterActions,scene,root.querySelector('[data-play-world]'),function(){sequenceBusy=false;if(node.afterEffect)state.flags[node.afterEffect]=true;done();});}else{if(node&&node.afterEffect)state.flags[node.afterEffect]=true;done();}}
  function ambushPortrait(view){return view.story?.tokenAmbush?.enabled&&(state.flags['route-lurker-met']||state.tokenAmbushProgress?.[state.sceneId]?.seen)?view.story.tokenAmbush.injury?.portrait:null;}
  function refreshHeroTokenPortrait(){if(!root||!data||!state||!w.ZargotaStoryOutfits)return;var token=root.querySelector('[data-token-id="'+data.heroTokenId+'"]');if(!token)return;var src=ambushPortrait(scene)||w.ZargotaStoryOutfits.tokenPortrait(data,state.character,token.dataset.baseImage||''),img=token.querySelector(':scope > img');if(src){if(!img){img=element('img');img.alt='';img.draggable=false;img.style.objectPosition='37% 42%';token.prepend(img);}img.style.scale=token.dataset.flipX==='true'?'-1 1':'1 1';if(img.getAttribute('src')!==src)img.src=src;}else if(img)img.remove();}
  function takeStoryDamage(amount, minimumHp=0){
    if(!state.character)return;
    const hp=Math.max(0,Number(state.character.hp)||0);
    const floor=Math.min(hp,minimumHp);
    state.character.hp=Math.max(floor,hp-Math.max(0,Number(amount)||0));
    renderHealth();
  }
  function renderHealth(){if(!root||!state||!state.character)return;var hud=root.querySelector('.zg-story-health');if(!hud){hud=element('div','zg-story-health');root.appendChild(hud);}w.ZargotaStoryHud.render(hud,state.character);w.ZargotaStoryHud.apply(root,data);refreshHeroTokenPortrait();}

function showInspection(node){
 if(objectLift&&node?.objectInspection&&objectLift.nodeId===node.id)return;
 if(objectLift){objectLift.dispose();objectLift=null;}
 if(node?.objectInspection&&w.ZargotaStoryObjectLift){objectLift=w.ZargotaStoryObjectLift.open(root,node,state,function(){if(!sound)return null;try{return audio||(audio=new (w.AudioContext||w.webkitAudioContext)());}catch{return null;}}, {onFinishLecture:completeBook,
    onLecture:(passages, onBeat) => playLectureSpread(node, passages, onBeat),
    onWritingChange:active => {
      const nav = root.querySelector('.zg-dialogue-page-nav');
      if (nav) nav.inert = active;
    },
    onAnswersChanged:() => { if (current?.bookReading && !timer && slidePlayback?.complete()) renderAnswers(); },
    nextLecture:() => slidePlayback?.next(), backLecture:() => slidePlayback?.back(), onPage:function(p){if(!objectLift||objectLift.nodeId!==node.id)return;if(node.objectInspection.sketchbook?.pageUnlocks)syncSketchBadge();var replay=readingReplay;readingReplay=true;drawDialogue(Object.assign({},node,p,{bookReading:true}));readingReplay=replay;},onBusy:function(busy){
      if (busy && isLecture(node)) {
        clearInterval(timer); timer=0;
        slidePlayback?.cancel(); slidePlayback=null;
        root.querySelector('.zg-story-dialogue').hidden=true;
        root.focus({preventScroll:true});
      }
      root.querySelectorAll('.zg-story-answers button').forEach(function(b){b.disabled=busy;});
    }});if(objectLift){if(imageSecretsStop){imageSecretsStop();imageSecretsStop=null;}if(imageMotionStop){imageMotionStop();imageMotionStop=null;}var old=root.querySelector('.zg-story-inspection');if(old)old.hidden=true;return;}}
 var existing=root&&root.querySelector('.zg-story-inspection'),signature=node&&node.image?JSON.stringify([node.image,typeof node.imageMotion==='string'?{type:node.imageMotion}:node.imageMotion||{},node.imageFit||'cover',node.imageZoom,node.imageRevealFrom,node.imageRevealDark,node.imageSequence,node.imageSecrets]):'';if(existing&&!existing.hidden&&signature&&existing.dataset.context===signature)return;if(imageSecretsStop){imageSecretsStop();imageSecretsStop=null;}if(imageMotionStop){imageMotionStop();imageMotionStop=null;}if(!root)return;var view=root.querySelector('.zg-story-inspection');if(!view){view=element('div','zg-story-inspection');var img=element('img');img.alt=t('Осмотр от первого лица','Огляд від першої особи');view.appendChild(img);root.querySelector('.zg-story-shade').after(view);}var introArt=root.querySelector('.zg-intro-dialogue-image'),continuesIntro=!!(node&&node.image&&introArt&&introArt.getAttribute('src')===node.image);view.classList.toggle('is-intro-continuation',continuesIntro);if(continuesIntro){var placeholder=view.querySelector('img');introArt.className='';introArt.style.cssText='';introArt.alt=t('Осмотр от первого лица','Огляд від першої особи');placeholder.replaceWith(introArt);}view.dataset.context=signature;view.hidden=!(node&&node.image);if(node&&node.image){var art=view.querySelector('img');if(art.getAttribute('src')!==node.image)art.src=node.image;art.style.objectFit=node.imageFit==='contain'?'contain':'cover';imageSecretsStop=w.ZargotaImageSecrets?.mount(view,art,node,data,state,function(result,cfg){renderHealth();var bag=root.querySelector('.zg-story-bag-button');if(bag)bag.classList.add('has-new-items');w.ZargotaStorySecrets.show(result,cfg,sound,function(){});});if(w.ZargotaStoryScreenFx){w.ZargotaStoryScreenFx.frame(art,node);imageMotionStop=(node.imageSequence||node.imageRevealFrom)&&w.ZargotaStoryImageReveal?w.ZargotaStoryImageReveal.play(view,art,node,{mixer:musicMixer,sound:sound,getVolume:function(){return environment?environment.getVolume():.6;},onAudioActive:function(active){if(environment&&node.imageSequence.replaceSpatialSound)environment.suspendSpatial(active);}}):w.ZargotaStoryScreenFx.motion(art,node.imageMotion);}}}
  function endDialogue(covered){if(objectLift){if(sequenceBusy)return;sequenceBusy=true;objectLift.close(function(){objectLift=null;sequenceBusy=false;endDialogue(true);});return;}if(current?.toyEpisodeEnd){if(sequenceBusy)return;sequenceBusy=true;root.classList.add('is-toy-silent-ending');transition=setTimeout(finishToyEpisode,1440);return;}stopToyReveal();stopToyTalk();root?.classList.remove('is-toy-story','is-toy-epilogue');if(!covered&&root&&root.classList.contains('open')&&root.querySelector('.zg-story-inspection:not([hidden])')&&w.ZargotaStoryBlink&&!w.ZargotaStoryBlink.busy()){if(w.ZargotaStoryBlink.run(function(){endDialogue(true);}))return;}w.ZargotaSnakeReach?.fadeBiteEffect();var mapToOpen=current&&current.openTravelMap;presentPassenger(null);showInspection(null);completeConversation();refreshInteractionMarkers();if(musicMixer)musicMixer.stopScope('dialogue');if(screenFxStop){screenFxStop();screenFxStop=null;}if(slidePlayback){slidePlayback.cancel();slidePlayback=null;}if(cameraEventStop){cameraEventStop();cameraEventStop=null;}if(cameraReturn){cameraReturn=false;cameraEventStop=w.ZargotaStoryCameraEvents.run({target:'hero',durationMs:1000},scene,root.querySelector('[data-play-world]'),state.position,{x:cameraX,y:cameraY},function(c){cameraX=c.x;cameraY=c.y;resize();});}clearInterval(timer);clearTimeout(transition);timer=transition=0;if(current&&current.complete===true&&(!(data.quests||[]).length||!state.quests?.active)){state.completed=true;if((data.quests||[]).length)renderQuests();else root.querySelector('[data-play-objective]').textContent=questLabel('✓ ',local(state,'objective')||local(data,'objective'));hint(t('Глава завершена. Можно вернуться в редактор или пройти заново.','Розділ завершено. Можна повернутися в редактор або пройти заново.'));}else hint('');current=null;state.nodeId=null;root.querySelector('.zg-story-dialogue').hidden=true;root.classList.remove('in-dialogue');w.ZargotaStoryHud.apply(root,data);root.focus();if(coachInspection)returnFromCoachInspection();checkDialogueMilestones();w.ZargotaStoryTravelMap?.refresh(state.flags);if(mapToOpen)openTravelMap(mapToOpen);}
  // Episode-authored milestones run only after a whole conversation closes.
  let albumNoticeTimer;
  let albumQuestObserver;
  function hasUnreadSketch(item){
    if(!item?.sketchbookNodeId || !state || !data)return false;
    const book=data.nodes.find(n=>n.id===item.sketchbookNodeId)?.objectInspection?.sketchbook;
    if(!book?.pageUnlocks || !w.ZargotaStorySketchbook)return false;
    const seen=state.bookChoices?.[item.sketchbookNodeId]?.seenPageCount || 0;
    return w.ZargotaStorySketchbook.availablePageCount(book,state)>Math.max(book.initialPages||0,seen);
  }
  function syncSketchBadge(){
    const bag=root?.querySelector('.zg-story-bag-button');
    if(!bag)return;
    const unread=state.character?.inventoryItems?.some(item=>item.qty!==0 && hasUnreadSketch(item)) || false;
    bag.classList.toggle('has-new-sketch',unread);
    if(unread)bag.setAttribute('aria-description',t('Появился новый рисунок','З’явився новий малюнок'));
    else bag.removeAttribute('aria-description');
  }
  function clearAlbumShortcut(){
    clearTimeout(albumNoticeTimer);
    albumQuestObserver?.disconnect();
    albumQuestObserver=null;
    root?.querySelector('.zg-album-shortcut')?.remove();
  }
  function syncAlbumShortcut(){
    if(current || (sequenceBusy && !canInspectCoachCabin()) || introRunning)return;
    const node=data.nodes.find(n=>n.objectInspection?.sketchbook?.pageUnlocks);
    if(!node)return;
    const book=node.objectInspection.sketchbook;
    const count=w.ZargotaStorySketchbook.availablePageCount(book,state);
    syncSketchBadge();
    if(count<=book.initialPages)return;
    state.bookChoices ||= {};
    const progress=state.bookChoices[node.id] ||= {};
    const fresh=count>(progress.announcedCount ?? book.initialPages);
    const atDesk=state.sceneId===node.editorSceneId;
    if(!fresh && atDesk)return;
    let shortcut=root.querySelector('.zg-album-shortcut');
    if(!shortcut){
      shortcut=button('',()=>openSketchbook(node),'zg-album-shortcut');
      const art=element('img');
      art.src=node.image;art.alt='';
      shortcut.setAttribute('aria-label',t('Открыть скетчбук','Відкрити скетчбук'));
      const message=element('span','',t('Появился новый рисунок','З’явився новий малюнок'));
      message.setAttribute('role','status');
      shortcut.append(art,message);
      root.append(shortcut);
      const quests=root.querySelector('.zg-story-quest');
      if(quests){
        const placeBelowQuests=()=>{
          shortcut.style.top=quests.offsetHeight ? (quests.offsetTop+quests.offsetHeight+22)+'px' : '';
        };
        placeBelowQuests();
        albumQuestObserver=new ResizeObserver(placeBelowQuests);
        albumQuestObserver.observe(quests);
      }
    }
    if(fresh){
      progress.announcedCount=count;
      if(sound)environment?.play('audio/vtt-actions/gm-action-approved-pencil.mp3',false,.64);
      shortcut.classList.add('is-new');
      clearTimeout(albumNoticeTimer);
      albumNoticeTimer=setTimeout(()=>{
        shortcut.classList.remove('is-new');
        if(atDesk)clearAlbumShortcut();
      },3200);
    }
  }
  function checkDialogueMilestones(){
    if(!state||current||sequenceBusy||introRunning)return;
    syncAlbumShortcut();
    var q=(data.quests||[]).find(function(q){return state.quests&&q.id===state.quests.active;});
    if(!q)return;
    state.dialogueMilestones=state.dialogueMilestones||{};
    var milestone=(q.milestones||[]).find(function(m){
      if(!m.id||state.dialogueMilestones[m.id]||m.sceneId&&m.sceneId!==state.sceneId||m.initial&&data.testLocation)return false;
      if((m.requiresFlags||[]).some(function(flag){return !state.flags?.[flag];}))return false;
      if(m.requiresEquippedItem&&!(state.character.inventoryItems||[]).some(function(i){return i.itemId===m.requiresEquippedItem&&i.equipped&&i.qty!==0;}))return false;
      if(!(data.nodes||[]).some(function(n){return n.id===m.nodeId;}))return false;
      var ids=Array.from(new Set(m.dialogueIds||[])),minimum=Number(m.minCompleted);
      return Number.isInteger(minimum)&&minimum>=0&&minimum<=ids.length&&ids.filter(function(id){return state.completedDialogues[id];}).length>=minimum;
    });
    if(milestone){state.dialogueMilestones[milestone.id]=true;startDialogue(milestone.nodeId);}
  }
  function shellEncounter(itemId){var cfg=data&&data.minigames&&data.minigames.shellCrack;return cfg&&cfg.enabled&&cfg.collectBeforeCrack&&(cfg.encounters||[]).find(function(e){return e.inventoryItemId===itemId;});}
  function canOpenShell(itemId){return !!shellEncounter(itemId);}
  function collectShell(spot,id){
    var flag=spot.successFlag||'shell-'+id,item=w.ZargotaStoryItems.list(data).find(function(i){return i.itemId===spot.inventoryItemId;});
    if(!item){hint(t('Закрытая ракушка не настроена в предметах эпизода.','Закриту мушлю не налаштовано в предметах епізоду.'));endDialogue();return;}
    if(state.flags[flag]||state.flags[flag+'-collected']){endDialogue();return;}
    var award=w.ZargotaStoryItems.award(state.character,item,1,false);state.character=award.character;state.flags[flag+'-collected']=true;
    if(!conversationEntryId)conversationEntryId=id;
    sequenceBusy=true;root.querySelector('.zg-story-dialogue').hidden=true;root.classList.remove('in-dialogue');
    root.querySelector('.zg-story-bag-button')?.classList.add('has-new-items');
    questActionStop=presentItemReward({item:item,qty:1},{pickupImage:item.inspectImage||item.image,pickupSound:item.inspectSound||'assets/stories/audio/heavy-cloth-rustle-jacobzeier-163164.mp3',pickupVolume:.09},function(){questActionStop=null;sequenceBusy=false;endDialogue();});
  }
  function openSketchbook(node){
    const onRide=canInspectCoachCabin();
    if(!node || current || coachInspection || (sequenceBusy && !onRide) || sceneFadeStop || introRunning)return false;
    if(onRide)beginCoachInspection();
    settleWalk();
    w.ZargotaStoryActors.close();
    startDialogue(node.id);
    return true;
  }
  function openInventorySketchbook(itemId){
    if(!state)return false;
    const item=state.character.inventoryItems.find(i=>i.itemId===itemId && i.qty!==0);
    const node=data.nodes.find(n=>n.id===item?.sketchbookNodeId && n.objectInspection?.sketchbook);
    return openSketchbook(node);
  }
  function openShell(itemId){
    var spot=shellEncounter(itemId);if(!spot||!state||!root?.classList.contains('open')||current||sequenceBusy||introRunning||cardGameStop||sceneFadeStop||!w.ZargotaStoryItems.canSpend(state.character,itemId,1))return false;
    cancelAnimationFrame(frame);frame=0;settleWalk();w.ZargotaStoryActors.close();playShell(spot,true);return true;
  }
  function playShell(spot,fromBag){
    var shell=data.minigames.shellCrack,id=spot.startNodeId,flag=spot.successFlag||'shell-'+id;
    if(state.flags[flag]){if(!fromBag){var repeat=state.flags[flag+'-spoiled']?(spot.spoiledRepeatNodeId||spot.repeatNodeId):spot.repeatNodeId;if(repeat&&repeat!==id)startDialogue(repeat);else endDialogue();}return;}
    if(!fromBag&&!conversationEntryId)conversationEntryId=id;
    sequenceBusy=true;root.querySelector('.zg-story-dialogue').hidden=true;root.classList.remove('in-dialogue');
    if(!state.flags[flag+'-rolled']){state.flags[flag+'-rolled']=true;state.flags[flag+'-spoiled-roll']=w.ZargotaShellCrack.outcome(Object.assign({},shell,{spoiledChance:spot.spoiledChance??shell.spoiledChance}))==='spoiled';}
    var config=Object.assign({},shell,{outcome:state.flags[flag+'-spoiled-roll']?'spoiled':'success'});
    cardGameStop=w.ZargotaShellCrack.open(config,sound,function(result){
      cardGameStop=null;if(state.dead)return;sequenceBusy=false;var opened=result==='success'||result==='spoiled';
      if(opened){state.flags[flag]=true;if(fromBag)w.ZargotaStoryItems.spend(state.character,spot.inventoryItemId,1);}else conversationEntryId='';
      if(result==='spoiled')state.flags[flag+'-spoiled']=true;
      if(fromBag&&!opened){endDialogue();return;}
      var next=result==='success'?spot.successNodeId:result==='spoiled'?(spot.spoiledNodeId||spot.abortNodeId):spot.abortNodeId;
      if(next&&next!==id)startDialogue(next);else endDialogue();
    });
  }
  function openTravelMap(itemId,silent){
    if(!state||!root||!root.classList.contains('open'))return false;
    if(root.dataset.groveDirection==='whisper-watch'&&dreadEncounter?.requestDeparture&&!dreadEncounter.requestDeparture())return false;
    var item=(state.character.inventoryItems||[]).find(function(i){return i.itemId===itemId&&i.qty!==0;}),map=item&&item.travelMap;
    const cabinItinerary=map?.mode==='itinerary' && canInspectCoachCabin() &&
      map.departureSceneId!==state.sceneId && map.destinations?.some(place=>place.sceneId===state.sceneId);
    const routeUnavailable=!map || (!cabinItinerary && (sequenceBusy || (map.requires && !state.flags[map.requires]))) ||
      (map.allowedScenes && !map.allowedScenes.includes(state.sceneId));
    if(routeUnavailable||tokenAmbush?.isGrabbing?.()||current||coachInspection||introRunning||cardGameStop||sceneFadeStop){if(!silent)hint(t('Карта сейчас недоступна. Завершите разговор или вернитесь в подходящую локацию.','Мапа зараз недоступна. Завершіть розмову або поверніться до відповідної локації.'));return false;}
    cancelAnimationFrame(frame);frame=0;settleWalk();
    if(w.ZargotaStoryTravelMap?.isOpen(map)){root.focus();return true;}
    w.ZargotaStoryActors.close();
    var travelLocked=forwardTravelStep()>=1;
    var itinerary=map.mode==='itinerary', inspectRoute=itinerary&&(map.departureSceneId!==state.sceneId||!!state.flags[map.boardedFlag]);
    const inspection=cabinItinerary?beginCoachInspection():null;
    var opened=w.ZargotaStoryTravelMap?.open(map,data.scenes||[],function(place){
      if(travelLocked||inspectRoute||place.landmark)return false;
      if(current||sequenceBusy||sceneFadeStop||place.requires&&!state.flags[place.requires])return false;
      if(place.sceneId&&place.sceneId===state.sceneId)return false;
      if(dreadEncounter?.requestDeparture&&!dreadEncounter.requestDeparture()){w.ZargotaStoryTravelMap?.close();return false;}
      var mapNodeId=place.nodeId;if(place.sceneId&&state.visitedScenes?.[place.sceneId]&&place.visitedNodeId&&(data.nodes||[]).some(function(n){return n.id===place.visitedNodeId;}))mapNodeId=place.visitedNodeId;
      if(mapNodeId){if(!(data.nodes||[]).some(function(n){return n.id===mapNodeId;}))return false;startDialogue(mapNodeId);root.focus();return true;}
      if(place.sceneId===state.sceneId){w.ZargotaStoryActors.close();root.focus();return true;}
      var entered=changeScene(place.sceneId,place.entryId||'');
      if(entered){if(itinerary&&map.boardedFlag)state.flags[map.boardedFlag]=true;w.ZargotaStoryActors.close();}return entered;
    },sound,{inspect:travelLocked||inspectRoute,travelLocked:travelLocked,flags:state.flags,currentSceneId:state.sceneId,visitedScenes:state.visitedScenes||{},host:map.mode==='inspect'?root:null,
      onClose:inspection?()=>returnFromCoachInspection(inspection):null})||false;
    if(!opened && inspection)returnFromCoachInspection(inspection);
    if(opened&&!cabinItinerary&&map.firstOpenNodeId&&!state.completedDialogues?.[map.firstOpenNodeId]&&(data.nodes||[]).some(function(n){return n.id===map.firstOpenNodeId;})){startDialogue(map.firstOpenNodeId);root.focus();}
    return opened;
  }
  function start(project,callback,testMode,saveText){
    if(!finishTextEdit(false))return;liveTextSave=testMode===true&&typeof saveText==='function'?saveText:null;if(!liveTextSave)liveTextEnabled=false;liveTextPages=new WeakMap();
    w.ZargotaStoryWagonMotion?.stop(root?.querySelector('[data-play-world]'));
    var testing=testMode===true;
    showInspection(null);
    if(w.ZargotaStoryActors)w.ZargotaStoryActors.close();cancel();ensure();conversationEntryId='';if(gameCursor)gameCursor.reset();if(!musicMixer&&w.ZargotaStoryAudioMixer)musicMixer=w.ZargotaStoryAudioMixer.create(function(){hint(t('Не удалось воспроизвести музыку','Не вдалося відтворити музику'));});if(environment)environment.dispose();environment=w.ZargotaStoryEnvironment?w.ZargotaStoryEnvironment.create(function(){hint(t('Не удалось воспроизвести аудио: проверьте файл и разрешение звука.','Не вдалося відтворити аудіо: перевірте файл і дозвіл звуку.'));},musicMixer):null;initialData=clone(project);data=clone(project);w.ZargotaToyStageCore?.preparePrelude(data);root.classList.toggle('is-toy-entry-preview',!!data.testToyStage);if(!data.startSceneId&&data.intro?.sceneId&&(data.scenes||[]).some(function(r){return r.id===data.intro.sceneId;}))data.startSceneId=data.intro.sceneId;if(data.playerSpeakerId&&data.player){data.speakers=data.speakers||{};data.speakers[data.playerSpeakerId]=Object.assign({},data.speakers[data.playerSpeakerId]||{},{name:data.player.name,nameUk:data.player.nameUk||data.player.name,portrait:data.player.portrait,position:'50% 50%',zoom:1});}scene=clone(((data.scenes||[]).find(function(r){return r.id===data.startSceneId;})||{}).scene||data.scene||{});cameraX=0;cameraY=0;onExit=callback||onExit;state=createState(data);state.sceneId=data.startSceneId||data.activeSceneId||'';if(data.testLocation&&data.testPreparedState){state=clone(data.testPreparedState);state.sceneId=data.startSceneId||data.activeSceneId||'';state.quests.active=data.initialQuestId||'';}var hero=(scene.tokens||[]).find(function(token){return token.id===data.heroTokenId;});if(hero&&scene.story){if(scene.story.spawnX!=null)hero.x=Number(scene.story.spawnX);if(scene.story.spawnY!=null)hero.y=Number(scene.story.spawnY);}state.visitedScenes=state.visitedScenes||{};state.visitedScenes[state.sceneId]=true;state.position=hero?{x:hero.x,y:hero.y}:{x:50,y:50};current=null;returnFocus=document.activeElement;root.classList.add('open');root.classList.remove('in-dialogue','is-keyboard-navigation');w.ZargotaStoryHud.apply(root,data);root.querySelector('.zg-story-dialogue').hidden=true;root.querySelector('[data-play-title]').textContent=questLabel('✧ ',local(data,'quest'));root.querySelector('[data-play-episode]').textContent=local(data,'episode');root.querySelector('[data-play-objective]').textContent=questLabel('□ ',local(data,'objective'));var tools=root.querySelector('nav');tools.replaceChildren(button(t('↻ Заново','↻ Заново'),function(){start(initialData,onExit,testing,liveTextSave);}),button(t('♪ Звук: вкл','♪ Звук: увімк'),function(){sound=!sound;if(musicMixer)musicMixer.setSound(sound);if(environment)environment.setSound(sound);if(questAudio)questAudio.setSound(sound);this.textContent=sound?t('♪ Звук: вкл','♪ Звук: увімк'):t('♪ Звук: выкл','♪ Звук: вимк');this.setAttribute('aria-pressed',String(sound));}),button(t('✎ Редактор','✎ Редактор'),exit));var volume=element('input');volume.type='range';volume.min=0;volume.max=1;volume.step=.05;volume.value=.6;volume.setAttribute('aria-label',t('Громкость окружения','Гучність оточення'));volume.style.width='90px';volume.oninput=function(){if(musicMixer)musicMixer.setVolume(this.value);if(environment)environment.setVolume(this.value);if(questAudio)questAudio.setVolume(this.value);};tools.appendChild(volume);if(w.ZargotaStoryActors)tools.appendChild(button(t('Сумка','Сумка'),function(){if(state.dead)return;if(tokenAmbush?.threatening()){hint(t('Эстерос: «Нет времени. Нужно уходить!»','Естерос: «Немає часу. Треба тікати!»'));return;}var bag=root.querySelector('.zg-story-bag-button');if(bag){bag.classList.remove('has-new-items');bag.setAttribute('aria-label',t('Сумка','Сумка'));bag.title=t('Сумка','Сумка');}w.ZargotaStoryActors.toggleCharacter(state.character,function(next){state.character=next;renderHealth();if(current){var p=w.ZargotaStoryActors.portrait(data,current,state.character);if(p&&p.portrait)root.querySelector('.zg-story-dialogue img').src=p.portrait;}},function(){resumeCoachArrival();checkDialogueMilestones();},function(){return sound;});}));var bagButton=tools.lastElementChild;if(bagButton&&bagButton.tagName==='BUTTON'){bagButton.classList.add('zg-story-bag-button');bagButton.dataset.newItemLabel=t('Новый предмет','Новий предмет');var bagIcon=element('img');bagIcon.src='images/vtt-icons/inventory.png';bagIcon.alt='';bagButton.replaceChildren(bagIcon);bagButton.setAttribute('aria-label',t('Сумка','Сумка'));bagButton.title=t('Сумка','Сумка');}var settings=element('details','zg-play-settings'),gear=element('summary','', '⚙'),settingsBody=element('div','zg-play-settings-body');gear.setAttribute('aria-label',t('Настройки','Налаштування'));gear.title=t('Настройки','Налаштування');Array.from(tools.children).forEach(function(c){if(!c.classList.contains('zg-story-bag-button'))settingsBody.appendChild(c);});mountTextEditing(settingsBody,testing);settings.append(gear,settingsBody);tools.prepend(settings);sound=true;if(musicMixer){musicMixer.setSound(true);musicMixer.setVolume(.6);}audioUnlockPending=true;if(environment)environment.setSound(true);settingsBody.querySelectorAll('button')[1].setAttribute('aria-pressed','true');renderHealth();renderWorld();hint('');root.focus();focusHero();introRunning=true;w.ZargotaStoryIntro.play(data,root,function(p){introProgress=p;resize();},afterIntro,{getAudio:function(){return environment?.getAmbientAudio?.();},audioStart:Number(scene?.story?.ambienceStart)||0});
    w.ZargotaStoryTestTools?.mount(root,{enabled:testing,get:function(){return {data:data,state:state,scene:scene};},busy:function(){return !!(current||introRunning||sequenceBusy||sceneFadeStop||cardGameStop);},refresh:function(){w.ZargotaStoryActors?.close();renderWorld();renderHealth();renderQuests();},reset:function(){start(initialData,onExit,true,liveTextSave);}});
  }

  function fireZones(clickId,elapsedMs){if(!environment||!state||tokenAmbush?.isGrabbing?.())return false;var events=environment.check(state.position,state.flags,clickId,elapsedMs);for(var i=0;i<events.length;i++){var z=events[i];consumeObject(z);if(z.musicEvent&&musicMixer)musicMixer.command(z.musicEvent);if(z.effect)state.flags[z.effect]=true;if(z.inspectImage){cancelAnimationFrame(frame);frame=0;showInspection({image:z.inspectImage});}if(z.sceneId){
      var afterArrival=z.sound && z.soundOnArrival===true ? function(arrived){if(arrived)environment?.playZone(z);} : null;
      changeScene(z.sceneId,z.entryId,afterArrival,false,z.directPassage===true);
      if(z.sound&&!afterArrival)environment.playZone(z);
      return true;
    }if(z.sound)environment.playZone(z);if(z.inspectImage)return true;if(z.burstEncounter&&w.ZargotaDreadEncounter){cancelAnimationFrame(frame);frame=0;settleWalk();sequenceBusy=true;dreadBurstStop=w.ZargotaDreadEncounter.burst(z.burstEncounter,{root:root},function(){dreadBurstStop=null;sequenceBusy=false;root.focus();});return true;}if(z.entryId){cancelAnimationFrame(frame);frame=0;startDialogue(z.entryId);return true;}}return false;}
  function firstVisitDialogue(){
    var id=(scene.story||{}).firstVisitDialogueId;
    return id&&!(state.completedFirstVisitDialogues||{})[id]&&!(state.completedDialogues||{})[id]&&(data.nodes||[]).some(function(n){return n.id===id;})?id:'';
  }
  function refreshEncounterRevision(saved,authored){
    var latest=authored.story||{};
    // Keep the progress of visited locations when an authored door is added or redrawn.
    for(const zone of latest.zones||[]){
      if(!zone.restoreIfMissing || !zone.id)continue;
      const prior=saved.story?.zones?.find(item=>item.id===zone.id);
      if(prior){
        if(zone.doorwayOutline && zone.sceneId && prior.sceneId===zone.sceneId){
          prior.doorwayOutline=clone(zone.doorwayOutline);
          prior.markerVisible=zone.markerVisible;
        }
        continue;
      }
      saved.story ||= {};
      saved.story.zones ||= [];
      saved.story.zones.push(clone(zone));
    }
    if(!latest.encounterRevision||saved.story?.encounterRevision===latest.encounterRevision)return saved;
    saved.story=saved.story||{};
    ['tokenAmbush','dreadEncounter','firstVisitDialogueId','encounterRevision','encounterTokenIds'].forEach(function(key){
      if(latest[key]!==undefined)saved.story[key]=clone(latest[key]);
    });
    // Retire obsolete encounter interactions without replacing saved geometry or loot.
    (saved.tokens||[]).forEach(function(token){
      var source=(authored.tokens||[]).find(function(t){return t.id===token.id;});
      if(source?.enabled===false&&source.visible===false){token.enabled=false;token.visible=false;}
    });
    // Only explicitly revised encounter landmarks adopt new authored placement.
    // Pickups, the hero and unrelated saved geometry are never migrated here.
    (latest.encounterTokenIds||[]).forEach(function(id){
      var source=(authored.tokens||[]).find(function(token){return token.id===id;});
      if(!source||source.pickup||source.type!=='note')return;
      saved.tokens=saved.tokens||[];
      var index=saved.tokens.findIndex(function(token){return token.id===id;});
      if(index<0)saved.tokens.push(clone(source));else saved.tokens[index]=clone(source);
    });
    (saved.story.zones||[]).forEach(function(zone){
      var source=(latest.zones||[]).find(function(z){return z.id===zone.id;});
      if(source?.enabled===false){zone.enabled=false;zone.markerVisible=source.markerVisible;}
    });
    return saved;
  }
  function changeScene(id,entryId,done,preserveSequence,directPassage,outgoingFrame){if(tokenAmbush?.isGrabbing?.()){if(done)done(false);return false;}if(id!==state.sceneId&&dreadEncounter?.requestDeparture&&!dreadEncounter.requestDeparture()){if(done)done(false);return false;}if(!forwardTravelAllowed(id)){hint(t('Этот путь уже позади. Продолжайте через деревню.','Цей шлях уже позаду. Рухайтеся далі через село.'));if(done)done(false);return false;}if(sceneFadeStop){if(done)done(false);return false;}var record=(data.scenes||[]).find(function(s){return s.id===id;});if(!record||!record.scene){hint(t('Сцена перехода не найдена. Сохраните её в редакторе.','Сцену переходу не знайдено. Збережіть її в редакторі.'));if(done)done(false);return false;}if(Array.isArray(data.presentation?.forwardTravelChain))state.forwardTravelStep=Math.max(forwardTravelStep(),data.presentation?.forwardTravelChain.indexOf(id));var carryInjury=reedsInjury?.prepareTransition(id);tokenAmbush?.depart(id);dreadEncounter?.depart();var travelFade=null;if(!directPassage)(w.ZargotaStoryItems?.list(data)||[]).some(function(item){travelFade=w.ZargotaStoryTravelMap?.transition(item.travelMap,state.sceneId,id);return !!travelFade;});if(preserveSequence){cancelAnimationFrame(frame);frame=0;settleWalk();if(cameraEventStop){cameraEventStop();cameraEventStop=null;}cameraReturn=false;}else{completeConversation();cancel(true,carryInjury);}blinkScene(function(){clearAlbumShortcut();showInspection(null);if(!preserveSequence)current=null;root.querySelector('.zg-story-dialogue').hidden=true;root.classList.remove('in-dialogue');w.ZargotaStoryHud.apply(root,data);var previous=(scene.tokens||[]).find(function(token){return token.id===data.heroTokenId;});state.sceneSnapshots=state.sceneSnapshots||{};state.sceneSnapshots[state.sceneId]=clone(scene);scene=refreshEncounterRevision(clone(state.sceneSnapshots[id]||record.scene),record.scene);if(Array.isArray(record.scene.story?.forwardOnlyTargets)){scene.story=scene.story||{};scene.story.forwardOnlyTargets=clone(record.scene.story.forwardOnlyTargets);scene.story.zones=(scene.story.zones||[]).filter(function(z){return !z.sceneId;}).concat(clone((record.scene.story.zones||[]).filter(function(z){return !!z.sceneId;})));}data.activeSceneId=id;data.walkable=(scene.story||{}).walkable||null;scene.tokens=scene.tokens||[];var hero=scene.tokens.find(function(token){return token.id===data.heroTokenId;});if(!hero&&previous){hero=clone(previous);hero.x=50;hero.y=50;scene.tokens.push(hero);}var spawn=scene.story||{},arrival=(spawn.arrivals||{})[state.sceneId];if(hero){if(arrival&&Number.isFinite(Number(arrival.x))&&Number.isFinite(Number(arrival.y))){hero.x=Number(arrival.x);hero.y=Number(arrival.y);}else{if(spawn.spawnX!=null)hero.x=Number(spawn.spawnX);if(spawn.spawnY!=null)hero.y=Number(spawn.spawnY);}}state.position=hero?{x:hero.x,y:hero.y}:{x:50,y:50};state.visitedScenes=state.visitedScenes||{};state.visitedScenes[state.sceneId]=true;state.visitedScenes[id]=true;if(travelFade)state.travelElapsedMinutes=(Number(state.travelElapsedMinutes)||0)+travelFade.minutes;state.sceneId=id;renderWorld();focusHero();hint('');},function(){var arrival=entryId||(!preserveSequence&&firstVisitDialogue());if(arrival)startDialogue(arrival);else syncAlbumShortcut();if(done)done(true);},travelFade||(record.scene.story&&record.scene.story.arrivalFade),outgoingFrame);return true;}
  function exit(){if(!finishTextEdit(false))return;w.ZargotaStoryWagonMotion?.stop(root?.querySelector('[data-play-world]'));cancel();if(w.ZargotaStoryActors)w.ZargotaStoryActors.close();if(environment)environment.dispose();if(root)root.classList.remove('open');current=null;if(audio){audio.close();audio=null;}var callback=onExit;onExit=null;if(callback)callback();if(returnFocus&&returnFocus.isConnected)returnFocus.focus();}
  w.ZargotaStoryPlayer={hasUnreadSketch,openInventorySketchbook,canOpenShell:canOpenShell,openShell:openShell,openTravelMap:openTravelMap,start:start,startTest:function(project,callback,saveText){start(project,callback,true,saveText);},stop:function(){onExit=null;exit();},travel:function(id,next){return changeScene(id,'',next,true);},getState:function(){return state?clone(state):null;}};
})(window);
