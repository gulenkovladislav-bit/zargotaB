(function(){
 'use strict';
 const $=id=>document.getElementById(id),engine=window.ZargotaToyStage;
 let lang=new URLSearchParams(location.search).get('lang')==='uk'?'uk':'ru',stopBoard=null,control=null,run=0,playing=false,paused=false,previewAudio=null,selected='all';
 const t=(ru,uk)=>lang==='uk'?uk:ru;
 // Authored A3 / B1 take. Old slider drafts deliberately do not affect playback.
 const effects=engine.approvedFinaleEffects;
 const phases={ready:['Выбери сцену для просмотра','Обери сцену для перегляду'],charge:['A3 · Копьё света','A3 · Спис світла'],impact:['Удар по короне','Удар по короні'],'crown-release':['Корона разбита · магия вырывается','Корону розбито · магія виривається'],'souls-released':['B1 · Освобождение душ','B1 · Звільнення душ'],'souls-converge':['Магия врывается в тела','Магія вривається в тіла'],'souls-ascend':['Души поднимаются вихрем','Душі здіймаються вихором'],'army-shattered':['Нежить угасает','Нежить згасає'],'choose-rupture':['Твой ход · выбери «Разрыв души»','Твій хід · обери «Розрив душі»'],'select-knight':['Нажми на рыцаря','Натисни на лицаря'],'knight-prepares':['Рыцарь отскакивает · собирает свет','Лицар відскакує · збирає світло'],'soul-rupture':['Разрыв души · заряд и выстрел','Розрив душі · заряд і постріл'],'knight-fallen':['Разрыв души · ударная волна','Розрив душі · ударна хвиля'],'finale-darkening':['Последний свет · затемнение','Останнє світло · затемнення'],complete:['Просмотр завершён','Перегляд завершено']};
 function draw(){
  $('lang').value=lang;document.documentElement.lang=lang;
  for(const [id,ru,uk] of [['title','Финал · просмотр эффектов','Фінал · перегляд ефектів'],['all','Всё подряд','Усе поспіль'],['dash','A3 · Рывок','A3 · Ривок'],['souls','B1 · Освобождение душ','B1 · Звільнення душ'],['rupture','Разрыв души','Розрив душі'],['replay','↻ Повторить','↻ Повторити'],['hint','Музыка включена · акцент 4:45. Нажми на сцену для отдельного просмотра.','Музику ввімкнено · акцент 4:45. Натисни на сцену для окремого перегляду.']])$(id).textContent=t(ru,uk);
  updateStatus();
 }
 function updateStatus(){const phase=phases[control?.phase]||phases.ready;$('phase').textContent=paused?t('Пауза','Пауза'):t(...phase);$('pause').textContent=paused?t('Продолжить','Продовжити'):t('Пауза','Пауза');$('pause').disabled=!playing||['choose-rupture','select-knight'].includes(control?.phase);for(const id of ['all','dash','souls','rupture'])$(id).setAttribute('aria-pressed',String(id===selected));}
 function mount(sound=false){stopBoard?.();previewAudio?.stop();previewAudio=window.ZargotaToyAudio?.open({sound,holdMusic:true,effectsVolume:.5});stopBoard=null;control=null;paused=false;playing=false;
  stopBoard=engine.openBoard({parent:$('scene'),role:'wizard',lang,sound,seed:31,stageId:'finale',stage:window.ZargotaToyCampaign.finaleStage,layout:window.ZargotaToyLayouts.stageLayout('finale',window.ZargotaToyLayouts.load()),finale:true,cinematicFinale:true,finaleEffectsPreview:true,interactiveFinalePreview:true,finaleEffectsConcept:'a3-b1',finaleEffects:effects,previewClock:{paused:false},audio:previewAudio,onEffectsPreviewReady(c){control=c;},onClose(){++run;mount();}});updateStatus();
 }
 async function play(part){const id=++run;selected=part;mount(true);playing=true;$('message').hidden=true;updateStatus();try{
   previewAudio?.finale(true,part==='souls'?285.9:part==='rupture'?291:285-effects.dashMs/1000);
   if(previewAudio){const deadline=Date.now()+8000;while(id===run&&previewAudio.scenePlayback()==='loading'&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,25));if(id!==run)return;if(previewAudio.scenePlayback()!=='playing')throw new Error('Preview music could not start');}
   await control.play(part);if(id===run)previewAudio?.fadeMusic(1800);
  }catch(error){console.error(error);if(id===run){previewAudio?.holdMusic();$('message').textContent=t('Не удалось проиграть сцену. Нажми «Повторить».','Не вдалося програти сцену. Натисни «Повторити».');$('message').hidden=false;}}finally{if(id===run){playing=false;paused=false;updateStatus();}}}
 for(const id of ['all','dash','souls','rupture'])$(id).onclick=()=>play(id);
 $('replay').onclick=()=>play(selected);$('pause').onclick=()=>{paused=!paused;control?.pause(paused);previewAudio?.pauseMusic(paused);updateStatus();};
 $('lang').onchange=()=>{lang=$('lang').value;++run;draw();mount();};
 const statusTimer=setInterval(updateStatus,150);window.addEventListener('pagehide',()=>{++run;clearInterval(statusTimer);stopBoard?.();previewAudio?.stop();});
 draw();mount();
})();
