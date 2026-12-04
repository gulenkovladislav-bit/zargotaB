(function(w){
 'use strict';
 const ROOT='assets/stories/esteros/', BG=ROOT+'toy-stage-backgrounds-v1/';
 const stages=[
  {id:'meadow',name:['I · Поляна','I · Галявина'],background:ROOT+'toy-stage-v2/meadow.png',exit:['К деревне','До села']},
  {id:'approach',name:['II · Подступы','II · Підступи'],background:BG+'approach.png',exit:['К домам','До хат']},
  {id:'village',name:['III · Деревня','III · Село'],background:BG+'village.png',exit:['К окраине','До околиці']},
  {id:'outskirts',name:['IV · Последний заслон','IV · Останній заслін'],background:BG+'outskirts.png',exit:['За деревню','За село']}
 ];
 const finaleStage={id:'finale',name:['V · За деревней','V · За селом'],background:BG+'finale.png',exit:['Дальше','Далі']};
 const upgrades={
  sturdy:{name:['Крепкие духи','Міцні духи'],description:['Все духи получают +1 к текущему и максимальному здоровью: теперь 3 HP. Новые восставшие тоже крепче.','Усі духи отримують +1 до поточного й максимального здоров’я: тепер 3 HP. Нові повсталі теж міцніші.']},
  doublecast:{name:['Двойная нить','Подвійна нитка'],description:['Две атаки тёмной нитью за ход вместо одной. Шаг остаётся один; дополнительную атаку нельзя потратить на призыв или поджог.','Дві атаки темною ниткою за хід замість однієї. Крок лишається один; додаткову атаку не можна витратити на поклик або підпал.']},
  burn:{name:['Адское пламя','Пекельне полум’я'],description:['Три снаряда за бой. Каждый наносит 2 урона существу или постройке. Рыцарь не загорается; остальные цели горят: ещё −1 HP в конце каждого раунда. Поджог не складывается.','Три снаряди за бій. Кожен завдає 2 шкоди істоті чи споруді. Лицар не займається; решта цілей горять: ще −1 HP наприкінці кожного раунду. Підпал не складається.']},
  snare:{name:['Тёмные путы','Темні пута'],description:['Одна способность за этап. Сокращает следующий шаг выбранного жителя вдвое. Дальность — как у тёмной нити.','Одна здібність за етап. Скорочує наступний крок обраного жителя вдвічі. Дальність — як у темної нитки.']},
  dash:{name:['Стремительный рывок','Стрімкий ривок'],description:['Способность и 1 надежда. Рывок на 175% обычного шага; позволяет быстро вернуться к отставшему.','Здібність та 1 надія. Ривок на 175% звичайного кроку; дозволяє швидко повернутися до відсталого.']},
  rally:{name:['Собраться с силами','Зібратися з силами'],description:['Способность, один раз за этап. Восстанавливает 2 надежды, но не здоровье и не погибших жителей.','Здібність, один раз за етап. Відновлює 2 надії, але не здоров’я й не загиблих жителів.']},
  reinforce:{name:['Крепче связать солому','Міцніше зв’язати солому'],description:['Постоянно: герой получает +2 к максимальному и текущему здоровью при выборе.','Постійно: герой отримує +2 до максимального й поточного здоров’я під час вибору.']},
  pursuit:{name:['Неотступные духи','Невідступні духи'],description:['Постоянно: все духи, включая новых призванных, проходят на 8 дальше за шаг. Радиус перехвата не меняется.','Постійно: усі духи, включно з новими покликаними, проходять на 8 далі за крок. Радіус перехоплення не змінюється.']},
  longreach:{name:['Дотянуться','Дотягнутися'],description:['Постоянно: +8 к дальности удара и прикрытия рыцаря либо заклинаний волшебника.','Постійно: +8 до дальності удару й прикриття лицаря або заклять чарівника.']}
 };
 Object.assign(upgrades,{
  'wide-magic':{name:['Расширение чар','Розширення чар'],description:['Нить и адское пламя поражают цели в небольшом круге. Призыв поднимает все доступные тела в том же круге.','Нитка й пекельне полум’я вражають цілі в невеликому колі. Поклик піднімає всі доступні тіла в тому самому колі.']},
  'life-drain':{name:['Похищение жизни','Викрадення життя'],description:['Прямой урон заклинаниями возвращает до 2 HP за ход. Избыточное лечение увеличивает максимум здоровья до 8 HP. Горение не лечит.','Пряма шкода закляттями повертає до 2 HP за хід. Надлишкове лікування збільшує максимум здоров’я до 8 HP. Горіння не лікує.']},
  bombard:{name:['Катапультный удар','Удар катапульти'],description:['Три залпа за бой, по 4 надежды: отметь точку в любом месте карты. Камень наносит врагам в круге 3 урона. Союзники не страдают. Требует основное действие.','Три залпи за бій, по 4 надії: познач точку в будь-якому місці мапи. Камінь завдає ворогам у колі 3 шкоди. Союзники не потерпають. Потребує основну дію.']},
  renewal:{name:['Ещё не конец','Ще не кінець'],description:['Раз за бой: всем живым союзникам на карте +1 к текущему и максимальному HP. Павшие необращённые жители возвращаются с 2 HP. Требует основное действие.','Раз за бій: усім живим союзникам на мапі +1 до поточного й максимального HP. Полеглі необернені жителі повертаються з 2 HP. Потребує основну дію.']},

  'double-strike':{name:['Двойной удар','Подвійний удар'],description:['Рыцарь может дважды ударить за ход. Шаг остаётся один.','Лицар може двічі вдарити за хід. Крок лишається один.']},
  horse:{name:['Лошадка','Коник'],description:['Два перемещения за ход и проход через союзников. Лошадка имеет 2 здоровья и принимает урон первой; когда она сломана, рыцарь продолжает пешком.','Два переміщення за хід і прохід крізь союзників. Коник має 2 здоров’я й першим приймає шкоду; коли він зламаний, лицар іде далі пішки.']},
  inspire:{name:['Воодушевление','Натхнення'],description:['За 3 надежды поднять знамя: лучники и копейщики рядом наносят на 1 урон больше до следующего хода рыцаря. Два применения за бой; эффект не складывается. Последняя надежда остаётся.','За 3 надії підняти прапор: лучники й списники поруч завдають на 1 більше шкоди до наступного ходу лицаря. Два застосування за бій; ефект не складається. Остання надія лишається.']},
  sweep:{name:['Круговой удар','Круговий удар'],description:['За 2 надежды ударить всех духов в пределах удара рыцаря. Последняя надежда остаётся.','За 2 надії вдарити всіх духів у межах удару лицаря. Остання надія лишається.']},
  'auto-raise':{name:['Восстань и повинуйся','Повстань і корись'],description:['Убитый твоей стороной человек сразу становится духом, готовым идти и атаковать. Погибшая нежить не возвращается.','Убита твоєю стороною людина відразу стає духом, готовим іти й атакувати. Полегла нежить не повертається.']}
 });
 function choices(role,owned,index){
  const order=(role==='knight'?[['double-strike','horse'],['inspire','sweep'],['bombard','renewal']]:[['sturdy','doublecast'],['burn','auto-raise'],['wide-magic','life-drain']])[index]||[];
  const learned=role==='wizard'?owned.map(id=>id==='reinforce'?'pursuit':id):owned;
  return order.filter(id=>!learned.includes(id)).slice(0,2);
 }
 function opponentUpgrade(role,owned,index){
  const offer=choices(role,owned,index);
  return offer[role==='knight'?Math.floor(Math.random()*offer.length):0];
 }
 function page(speaker,text,textUk){return {speaker:'esteros-toy-'+speaker,emotion:'neutral',showPortrait:true,portraitOverride:false,text,textUk};}
 function dialogue(id,pages){return {id,kind:'dialogue',toyDialogue:true,editorSceneId:'scene-esteros-family-hut',title:pages[0].text.slice(0,45),titleUk:pages[0].textUk.slice(0,45),textSpeed:36,textAnimation:'typewriter',...pages[0],slides:pages.slice(1),links:[]};}
 const nodes=[
  dialogue('home-toy-finale-timed-saved',[
   page('wizard','…','…'),
   page('wizard','Ты не спас их. Только отсрочил конец.','Ти не врятував їх. Лише відтермінував кінець.'),
   page('knight','Я дал им ещё один день.','Я дав їм іще один день.'),
   page('wizard','Чтобы завтра они потеряли всё?','Щоб завтра вони втратили все?'),
   page('knight','Чтобы сегодня успели побыть друг с другом.','Щоб сьогодні встигли побути разом.'),
   page('wizard','А тебе? Что даст тебе последняя надежда?','А тобі? Що дасть тобі остання надія?'),
   page('knight','Шанс не отдать тебе и этот день.','Шанс не віддати тобі й цей день.')]),
  dialogue('home-toy-finale-timed-lost',[
   page('wizard','…','…'),
   page('wizard','Никто не ушёл. Что тебе дала твоя надежда?','Ніхто не пішов. Що тобі дала твоя надія?'),
   page('knight','Я был с ними до конца.','Я був із ними до кінця.'),
   page('wizard','И не спас ни одного.','І не врятував жодного.'),
   page('knight','Знаю.','Знаю.'),
   page('wizard','Тогда зачем ты ещё стоишь?','Тоді чому ти досі стоїш?'),
   page('knight','Чтобы ты не пошёл дальше.','Щоб ти не пішов далі.')]),
  dialogue('home-toy-meadow-arrival-wizard',[page('wizard','Бегите. Посмотрим, кто из вас отстанет.','Тікайте. Подивимось, хто з вас відстане.')]),
  dialogue('home-toy-meadow-arrival-knight',[page('knight','К деревне. Не останавливайтесь — я прикрою тех, кто сзади.','До села. Не зупиняйтеся — я прикрию тих, хто позаду.')]),
  dialogue('home-toy-campaign-meadow-knight',[page('knight','Идите к деревне. Я отведу их от тропы.','Ідіть до села. Я відведу їх від стежки.')]),
  dialogue('home-toy-campaign-approach',[
   page('wizard','За этими стенами вас не будет видно. Думаешь, я вас не достану?','За цими стінами вас не буде видно. Думаєш, я вас не дістану?'),
   page('knight','Кто не успевает к дороге — в дома! Остальные, идите. Не ждите меня.','Хто не встигає до дороги — у хати! Решта, ідіть. Не чекайте на мене.'),
   page('wizard','Ты ведь не сможешь закрыть собой каждую дверь.','Ти ж не зможеш затулити собою кожні двері.'),
   page('knight','Зато ты всё ещё стоишь здесь и говоришь со мной.','Зате ти досі стоїш тут і говориш зі мною.')]),
  dialogue('home-toy-campaign-village',[
   page('knight','Держите дорогу! Там ещё люди.','Тримайте дорогу! Там ще люди.'),
   page('wizard','Одних проводишь. За другими придётся вернуться.','Одних проведеш. По інших доведеться повернутися.'),
   page('knight','Вернусь.','Повернуся.')]),
  dialogue('home-toy-campaign-outskirts',[
   page('knight','Дальше, за деревню! Кто может идти — помогите отставшим.','Далі, за село! Хто може йти — допоможіть відсталим.'),
   page('wizard','Сколько ещё ты будешь их прикрывать?','Скільки ще ти їх прикриватимеш?'),
   page('knight','Пока они не уйдут.','Поки вони не підуть.')]),
  dialogue('home-toy-finale-retreat',[
   page('knight','Идите. Я следом.','Ідіть. Я слідом.')]),
  dialogue('home-toy-finale-surrounded-saved',[
   page('wizard','Они ушли. А тебя оставили.','Вони пішли. А тебе залишили.'),
   page('knight','Я велел им идти.','Я звелів їм іти.')]),
  dialogue('home-toy-finale-surrounded-lost',[
   page('wizard','Никого не осталось.','Нікого не лишилося.'),
   page('knight','Я остался.','Я лишився.')]),
  dialogue('home-toy-finale-resolve-saved',[
   page('wizard','Остался один. Кого ты теперь спасёшь?','Лишився сам. Кого ти тепер урятуєш?'),
   page('knight','Тех, кого ты уже не видишь.','Тих, кого ти вже не бачиш.')]),
  dialogue('home-toy-finale-resolve-lost',[
   page('wizard','И куда теперь?','І куди тепер?'),
   page('knight','К тебе.','До тебе.')]),
  dialogue('home-toy-campaign-ending-saved',[
   page('wizard','И ради этого ты остался?','І заради цього ти лишився?'),
   page('knight','Они живы.','Вони живі.')]),
  dialogue('home-toy-campaign-ending-defeated',[
   page('wizard','Ты не успел.','Ти не встиг.'),
   page('knight','Они ещё идут.','Вони ще йдуть.')]),
  dialogue('home-toy-campaign-ending-lost',[
   page('wizard','Теперь некому уходить.','Тепер нікому йти.'),
   page('knight','Знаю.','Знаю.')])
 ];
 function withDialogues(project){
  const p=project||{},byId=new Set((p.nodes||[]).map(n=>n.id));
  return {...p,speakers:{'esteros-toy-knight':{name:'Рыцарь',nameUk:'Лицар',portrait:ROOT+'toy-stage-v2/knight.png'},'esteros-toy-wizard':{name:'Волшебник',nameUk:'Чарівник',portrait:ROOT+'toy-stage-v2/wizard.png'},...(p.speakers||{})},nodes:[...(p.nodes||[]),...nodes.filter(n=>!byId.has(n.id))]};
 }
 function open(config){
  const lang=config.lang==='uk'?1:0,t=(ru,uk)=>lang?uk:ru,host=config.parent||document.body,project=withDialogues(config.project);
  const shell=document.createElement('section');shell.className='zg-toy-campaign';shell.setAttribute('aria-label',t('Игра с мамой','Гра з мамою'));host.appendChild(shell);
  // Temporary author testing shortcut; reuse the board's existing completion command.
  const quickTest=config.temporaryStageSkip!==false&&!config.practice;
  const skipStage=document.createElement('button');skipStage.type='button';skipStage.className='zg-toy-test-skip';
  skipStage.textContent=t('Тест · Пройти этап','Тест · Пройти етап');
  skipStage.title=t('Завершить бой и перейти дальше через обычный выбор улучшения','Завершити бій і перейти далі через звичайний вибір покращення');
  skipStage.hidden=true;skipStage.disabled=true;let stageTestControl=null;
  if(quickTest)shell.appendChild(skipStage);
  skipStage.onclick=()=>{if(stopped||skipStage.disabled||!stageTestControl?.enabled)return;const control=stageTestControl;skipStage.disabled=true;if(control.complete?.()===false)skipStage.disabled=!stageTestControl?.enabled;};
  function updateStageTest(control){stageTestControl=control;skipStage.disabled=!control?.enabled;config.onTestControls?.(control);}
  let stopped=false,boardStop=null,dialogueStop=null,overlay=null,index=Math.max(0,Math.min(4,Math.floor(Number(config.startIndex)||0))),carry=config.carry||null,history=[],sound=config.sound!==false;
  // Only an explicit direct-finale test receives sample actors; the played route uses its real carry.
  if(index===4&&!carry)carry={survivorIds:['villager','mother'],residents:[{id:'villager',kind:'villager',hp:1,maxHp:1},{id:'mother',kind:'mother',hp:1,maxHp:1}],spirits:[{id:'minion',hp:2,maxHp:2},{id:'minion2',hp:2,maxHp:2},{id:'minion3',hp:2,maxHp:2}],knightHp:2,knightMaxHp:5,wizardHp:5,wizardMaxHp:5,combatHope:3,lost:3,souls:3,escaped:2,remaining:0,previousEscaped:0,previousStranded:0,originalTotal:5};
  const checkpointKey='zg-toy-checkpoint-v1:'+String(config.project?.id||'local')+':'+(config.role||'wizard');
  let restored=null;try{if(config.startIndex==null&&!config.practice)restored=Object.prototype.hasOwnProperty.call(config,'resumeCheckpoint')?config.resumeCheckpoint:JSON.parse(w.sessionStorage?.getItem(checkpointKey)||'null');}catch(_){}
  const audio=config.audio||w.ZargotaToyAudio?.open({parent:shell,sound,holdMusic:(restored?.index??index)===4,stageId:stages[Math.min(3,restored?.index??index)]?.id,finaleAt:config.finaleAt,finaleImpactAt:config.finaleImpactAt});
  const flankArrivals=!config.practice&&config.flankArrivals!==false;
  let queuedArrivalPlan=config.arrivalPlan,lastSoulGain=0,transition=null,transitionTimer=null;
  const learned={knight:[...(config.upgrades?.knight||[])],wizard:(config.upgrades?.wizard||[]).map(id=>id==='reinforce'?'pursuit':id)};
  // Direct-stage tests also exercise both knight builds; explicit and saved upgrades stay intact.
  if(index>0&&!config.upgrades){for(let tier=0;tier<Math.min(index,3);tier++)learned.knight.push(opponentUpgrade('knight',learned.knight,tier));learned.wizard=['sturdy','burn','wide-magic'].slice(0,index);}
  if(restored){index=restored.index;carry=restored.carry;history=restored.history||[];Object.assign(learned,restored.learned);queuedArrivalPlan=restored.arrivalPlan;transition=typeof restored.choice==='object'?restored.choice:null;}
  function saveCheckpoint(boardState,choice=false){if(config.practice||config.startIndex!=null)return;const checkpoint=JSON.parse(JSON.stringify({index,carry,history,learned,arrivalPlan:queuedArrivalPlan,boardState,choice:choice?(transition||true):false}));config.onCampaignCheckpoint?.(checkpoint);try{if(!Object.prototype.hasOwnProperty.call(config,'resumeCheckpoint'))w.sessionStorage?.setItem(checkpointKey,JSON.stringify(checkpoint));}catch(_){}}
  function clearCheckpoint(){config.onCampaignCheckpoint?.(null);try{if(!Object.prototype.hasOwnProperty.call(config,'resumeCheckpoint'))w.sessionStorage?.removeItem(checkpointKey);}catch(_){}}
  function clearBoard(){skipStage.hidden=true;skipStage.disabled=true;stageTestControl=null;const stop=boardStop;boardStop=null;stop?.();}
  function dispose(){if(stopped)return;stopped=true;if(transitionTimer!=null)clearTimeout(transitionTimer);clearBoard();dialogueStop?.();dialogueStop=null;overlay?.remove();if(!config.audio)audio?.stop();shell.remove();}
  function close(){if(stopped)return;dispose();config.onClose?.();}
  function restartAfterDefeat(){
   if(stopped||transition?.phase==='defeat')return;
   if(transitionTimer!=null)clearTimeout(transitionTimer);
   transition={phase:'defeat'};clearCheckpoint();overlay?.remove();
   overlay=document.createElement('section');overlay.className='zg-toy-defeat';overlay.tabIndex=-1;overlay.setAttribute('role','alert');
   const title=document.createElement('h2');title.textContent=t('Попробуем ещё раз','Спробуймо ще раз');
   const quote=document.createElement('p');quote.textContent=t('Игра начнётся заново','Гра почнеться знову');
   overlay.append(title,quote);shell.appendChild(overlay);overlay.focus({preventScroll:true});
   // No receipt or reward is accepted. Rebuild only after the dark interlude;
   // disposing the campaign cancels this timer, including during a close/reload.
   transitionTimer=setTimeout(()=>{
    transitionTimer=null;if(stopped)return;
    clearBoard();overlay?.remove();overlay=null;index=0;carry=null;history=[];
    learned.knight=[];learned.wizard=[];queuedArrivalPlan=undefined;lastSoulGain=0;transition=null;restored=null;
    saveCheckpoint();launch();
   },4200);
  }
  function final(receipt,cinematic=false){
   clearCheckpoint();
   clearBoard();if(stopped)return;
   shell.style.backgroundImage='url("'+(cinematic?(config.finaleStage?.background||finaleStage.background):stages[index].background)+'")';
   const totals=receipt.campaignTotals||receipt.outcome?.campaignTotals;
   const stageSaved=Number(receipt.saved)||0,saved=totals?.saved??((Number(carry?.previousEscaped)||0)+stageSaved),lost=totals?.lost??carry?.lost??(Number(receipt.lost)||0);
   const stranded=totals?.stranded??((Number(carry?.previousStranded)||0)+Math.max(0,Number(receipt.outcome?.remaining??carry?.remaining)||0));
   const souls=totals?.souls??w.ZargotaToyBattleCore.soulCount?.(carry)??Math.max(0,Number(carry?.souls)||0);
   const result={...receipt,campaignComplete:true,stages:history,upgrades:learned,saved,lost,stranded,souls,originalTotal:totals?.originalTotal??carry?.originalTotal??5};
   const defeated=receipt.outcome?.knightFallen && (receipt.outcome?.remaining>0 || stageSaved>0);
   const node=project.nodes.find(n=>n.id==='home-toy-campaign-ending-'+(defeated?'defeated':stageSaved?'saved':'lost'));
   let finished=false;
   const done=()=>{if(stopped||finished)return;finished=true;dialogueStop=null;dispose();config.onComplete?.(result);};
   if(!cinematic&&w.ZargotaCardEvents?.dialogue){const cancel=w.ZargotaCardEvents.dialogue(project,node,shell,{lang:lang?'uk':'ru',flags:config.dialogueFlags||{},character:config.character},done);if(stopped||finished)cancel?.();else dialogueStop=cancel;}else done();
  }
  function prepareFinale(previousReceipt){
   if(stopped)return;
   if(config.finaleTestEntry&&!learned.wizard.includes('soul-rupture'))learned.wizard.push('soul-rupture');
   if(!config.finaleFilm||learned.wizard.includes('soul-rupture')){launchFinale(previousReceipt);return;}
   index=4;transition={phase:'final-upgrade'};saveCheckpoint(null,true);audio?.holdMusic?.();
   shell.style.backgroundImage='url("'+stages[3].background+'")';
   overlay=document.createElement('section');overlay.className='zg-toy-upgrades';overlay.dataset.role='wizard';overlay.dataset.phase='final-upgrade';overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');
   const title=document.createElement('h2');title.className='zg-toy-transition-title';title.id='zg-toy-final-upgrade-title';title.textContent=config.role==='knight'?t('Волшебник обретает силу','Чарівник здобуває силу'):t('Стань могущественнее','Стань могутнішим');overlay.setAttribute('aria-labelledby',title.id);
   const cards=document.createElement('div');cards.className='zg-toy-upgrade-cards';
   const card=document.createElement('button');card.type='button';card.className='zg-toy-upgrade';card.dataset.upgrade='soul-rupture';
   const art=document.createElement('img');art.className='zg-toy-upgrade-art';art.src=ROOT+'toy-finale-film-v1/soul-rupture.png';art.alt='';art.draggable=false;
   const name=document.createElement('strong');name.textContent=t('Разрыв души','Розрив душі');
   const desc=document.createElement('span');desc.textContent=t('Фиолетовые нити пронзают душу. Её разрыв высвобождает волну силы.','Фіолетові нитки пронизують душу. Її розрив вивільняє хвилю сили.');
   const quote=document.createElement('em');quote.className='zg-toy-upgrade-quote';quote.textContent=t('«Не всякая тишина — покой».','«Не кожна тиша — спокій».');
   card.append(art,name,desc,quote);cards.append(card);
   const secret=document.createElement('div');secret.className='zg-toy-final-secret';
   const backs=document.createElement('div');backs.className='zg-toy-final-card-backs';backs.setAttribute('aria-hidden','true');
   for(let i=0;i<3;i++){const back=document.createElement('i');back.style.setProperty('--card-index',i);backs.append(back);}
   const caption=document.createElement('p');caption.textContent=t('Рыцарь делает свой выбор…','Лицар робить свій вибір…');secret.append(backs,caption);
   const closeButton=document.createElement('button');closeButton.type='button';closeButton.className='zg-toy-upgrade-close';closeButton.textContent='×';closeButton.setAttribute('aria-label',t('Закрыть игру','Закрити гру'));closeButton.onclick=close;
   overlay.append(title,cards,secret,closeButton);shell.append(overlay);card.focus?.({preventScroll:true});
   let accepted=false;
   card.onclick=()=>{
    if(stopped||accepted)return;accepted=true;card.disabled=true;card.dataset.selection='chosen';
    learned.wizard.push('soul-rupture');transition=null;saveCheckpoint(null);audio?.play?.('upgrade',{durationMs:760});
    const proceed=()=>{transitionTimer=null;if(stopped)return;overlay?.remove();overlay=null;launchFinale(previousReceipt);};
    if(config.reducedMotion||w.matchMedia?.('(prefers-reduced-motion: reduce)').matches)proceed();else transitionTimer=setTimeout(proceed,760);
   };
   overlay.addEventListener?.('keydown',event=>{if(event.key!=='Tab')return;event.preventDefault();(document.activeElement===card?closeButton:card).focus?.();});
  }
  function launchFinale(previousReceipt){
   if(stopped)return;index=4;audio?.holdMusic?.();saveCheckpoint(null);
   const stage={...finaleStage,...config.finaleStage},core=w.ZargotaToyBattleCore;
   const totals={saved:(Number(carry?.previousEscaped)||0)+(Number(previousReceipt.saved)||0),lost:carry?.lost??(Number(previousReceipt.lost)||0),stranded:(Number(carry?.previousStranded)||0)+Math.max(0,Number(previousReceipt.outcome?.remaining??carry?.remaining)||0),souls:core.soulCount?.(carry)??Math.max(0,Number(carry?.souls)||0),originalTotal:carry?.originalTotal??5};
   shell.style.backgroundImage='url("'+stage.background+'")';let settled=false;
   const cancel=w.ZargotaToyStage.openBoard({...config,testControls:quickTest||config.testControls,parent:shell,project,stage,stageId:'finale',layout:stageLayout(stage),carry,upgrades:{knight:[...learned.knight],wizard:[...learned.wizard]},audio,sound,openingDialogueId:null,cinematicFinale:true,finale:true,finaleTotals:totals,deferFinale:false,flankArrivals:false,arrivalPlan:undefined,
    onSoundChange(value){if(stopped||settled)return;sound=value;audio?.setMuted(!sound);config.onSoundChange?.(value);},
    onClose(snapshot){if(stopped||settled)return;if(snapshot&&!config.cinematicFinale)saveCheckpoint(snapshot);settled=true;close();},
    onComplete(receipt){if(stopped||settled)return;settled=true;clearBoard();const finalReceipt={...receipt,campaignTotals:receipt.campaignTotals||receipt.outcome?.campaignTotals||totals};history.push({stageId:'finale',cinematic:true,saved:finalReceipt.campaignTotals.saved,lost:finalReceipt.campaignTotals.lost,outcome:receipt.outcome});final(finalReceipt,true);}
   });
   if(stopped||settled)cancel?.();else boardStop=cancel;
  }
  function stageLayout(stage){
   const layout=w.ZargotaToyLayouts?.stageLayout?.(stage.id,config.layouts||project.toyLayouts||{})||(config.layouts||project.toyLayouts||{})[stage.id];
   // In a played campaign the slots place the carried army; they never supply
   // replacement spirits. Standalone stage tests still use the authored army.
   return carry&&layout?{...layout,inheritSpirits:true}:layout;
  }
  function arrivalPreview(onChange){
   const next=stages[index+1];if(!next)return null;
   const layout=stageLayout(next),inherited=layout?.inheritSpirits!==false;
   const authored=(layout?.objects||[]).filter(o=>o.kind==='minion').length;
   const count=config.guaranteedArmy===false?(inherited?(carry?.spirits||[]).length:authored):w.ZargotaToyBattleCore.startingSpiritCount(next.id,inherited?carry:null,authored);
   const core=w.ZargotaToyBattleCore,sides=flankArrivals?(core.arrivalSides?.(next.id,count)||[]):[],counts={};
   const directions=flankArrivals?(core.arrivalDirections?.(next.id)||Array.from(new Set(core.arrivalSides?.(next.id,4)||[]))):[];
   const manual=config.role!=='knight'&&count>0&&directions.length>0;
   const souls=core.soulCount?.(carry)??Math.max(0,Number(carry?.souls)||0);
   for(const side of sides)counts[side]=(counts[side]||0)+1;
   const savedPlan=transition?.plan;
   if(manual&&savedPlan&&directions.every(side=>Number.isInteger(savedPlan[side])&&savedPlan[side]>=0)&&directions.reduce((n,side)=>n+savedPlan[side],0)<=count){for(const side of directions)counts[side]=savedPlan[side];}
   const labels={bottom:t('Снизу','Знизу'),top:t('Сверху','Згори'),left:t('Слева','Ліворуч'),right:t('Справа','Праворуч')};
   const preview=document.createElement('section');preview.className='zg-toy-arrival-preview';preview.dataset.stage=next.id;preview.dataset.count=String(count);preview.dataset.souls=String(souls);preview.dataset.soulGain=String(lastSoulGain);preview.dataset.manual=String(manual);
   preview.setAttribute('aria-label',t('Следующая локация','Наступна локація'));
   const allocated=()=>Object.values(counts).reduce((sum,n)=>sum+n,0),remaining=()=>count-allocated();
   const header=document.createElement('div');header.className='zg-toy-arrival-header';
   const destination=document.createElement('strong');destination.textContent=next.name[lang];
   const stat=document.createElement('p');stat.className='zg-toy-arrival-souls';
   const medallion=document.createElement('img');medallion.src=ROOT+'toy-stage-v3/skill-summon.png';medallion.alt='';medallion.draggable=false;medallion.setAttribute('aria-hidden','true');
   const caption=document.createElement('span'),number=document.createElement('b');
   caption.textContent=t('Загублено душ: ','Загублено душ: ');number.textContent=String(souls);stat.append(medallion,caption,number);
   header.append(destination,stat);
   const reserve=document.createElement('div');reserve.className='zg-toy-arrival-reserve';
   reserve.setAttribute('aria-label',t('Свободные духи','Вільні духи'));
   const status=document.createElement('span');status.className='zg-toy-arrival-status';status.setAttribute('role','status');
   const pool=document.createElement('div');pool.className='zg-toy-arrival-pool';reserve.append(status,pool);
   const map=document.createElement('div');map.className='zg-toy-arrival-map';
   Object.assign(map.style,w.ZargotaToyLayouts?.background?.(next,layout?.camera,1.6)||{backgroundImage:'url("'+next.background+'")'});
   const marks={};
   function token(side){
    const node=document.createElement(manual&&side?'button':'span');node.className='zg-toy-arrival-token';
    const img=document.createElement('img');img.src=ROOT+'toy-stage-v4/spirit.png';img.alt='';img.draggable=false;img.width=38;img.height=38;node.append(img);
    if(manual&&side){
     node.type='button';node.dataset.arrivalSide=side;node.dataset.arrivalChange='-1';
     node.setAttribute('aria-label',t('Вернуть духа: ','Повернути духа: ')+labels[side]);
     node.title=t('Вернуть в запас','Повернути в запас');
     const remove=document.createElement('span');remove.className='zg-toy-arrival-remove';remove.textContent='−';remove.setAttribute('aria-hidden','true');node.append(remove);
     node.onclick=()=>{if(!counts[side])return;counts[side]--;renderAllocation();marks[side].arrow.focus();};
    }
    return node;
   }
   for(const side of count>0?directions:[]){
    if(!labels[side])continue;
    const mark=document.createElement('div');mark.className='zg-toy-arrival-edge';mark.dataset.side=side;
    const arrow=document.createElement(manual?'button':'span');arrow.className='zg-toy-arrival-arrow';
    arrow.textContent={bottom:'↑',top:'↓',left:'→',right:'←'}[side];
    arrow.setAttribute('aria-label',t('Добавить духа: ','Додати духа: ')+labels[side]);arrow.title=labels[side];
    if(manual){arrow.type='button';arrow.dataset.arrivalSide=side;arrow.dataset.arrivalChange='1';arrow.onclick=()=>{if(remaining()<=0)return;counts[side]=(counts[side]||0)+1;renderAllocation();};}
    const group=document.createElement('div');group.className='zg-toy-arrival-group';
    const number=document.createElement('b');number.className='zg-toy-arrival-count';
    mark.append(arrow,group,number);map.append(mark);marks[side]={mark,arrow,group,number};
   }
   function renderAllocation(){
    const left=directions.length?remaining():0;preview.dataset.unassigned=String(left);
    for(const side of directions){
     const n=counts[side]||0,visual=marks[side];if(!visual)continue;
     visual.number.textContent=String(n);visual.mark.dataset.count=String(n);visual.mark.dataset.empty=String(!n);
     visual.arrow.setAttribute('aria-disabled',String(manual&&left<=0));
     visual.group.textContent='';for(let i=0;i<n;i++)visual.group.append(token(side));
    }
    pool.textContent='';for(let i=0;i<(directions.length?left:count);i++)pool.append(token());
    status.textContent=t('Духи: ','Духи: ')+count+(manual&&left?' · '+t('в запасе: ','у запасі: ')+left:'');
    reserve.dataset.empty=String(!left);onChange?.();
   }
   renderAllocation();preview.append(header,reserve,map);
   return {node:preview,complete:()=>!directions.length||remaining()===0,plan:()=>directions.length?Object.fromEntries(directions.map(side=>[side,counts[side]||0])):undefined};
  }
  function showChoices(){
   if(stopped)return;
   shell.style.backgroundImage='url("'+stages[index].background+'")';
   const own=config.role==='knight'?'knight':'wizard',other=own==='knight'?'wizard':'knight';
   const offer=choices(own,learned[own],index),opponentOffer=choices(other,learned[other],index);
   if(!transition||transition.upgrade&&!offer.includes(transition.upgrade))transition={phase:'upgrade',upgrade:null};
   if(!opponentOffer.includes(transition.opponent))transition.opponent=opponentUpgrade(other,learned[other],index);
   const opponent=transition.opponent;
   saveCheckpoint(null,true);
   overlay=document.createElement('section');overlay.className='zg-toy-upgrades';overlay.dataset.role=own;overlay.dataset.phase='upgrade';overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');
   const title=document.createElement('h2');title.className='zg-toy-transition-title';title.id='zg-toy-transition-title';title.setAttribute('tabindex','-1');overlay.setAttribute('aria-labelledby',title.id);overlay.append(title);
   const phrases=own==='wizard'?[t('Стань могущественнее','Стань могутнішим'),t('Усиль свою власть','Зміцни свою владу')]:[t('Найди в себе силы','Знайди в собі сили'),t('Стань опорой','Стань опорою')];
   title.textContent=phrases[Math.min(index,1)];
   const cards=document.createElement('div');cards.className='zg-toy-upgrade-cards';overlay.appendChild(cards);
   let chosen=false,selected=transition.upgrade,arrivals;
   const next=document.createElement('button');next.type='button';next.className='zg-toy-upgrade-continue';next.hidden=true;
   next.textContent=own==='wizard'?t('Начать вторжение','Розпочати вторгнення'):t('Встретить врага','Зустріти ворога');
   const allocationChanged=()=>{if(!arrivals)return;next.disabled=!arrivals.complete();transition.plan=arrivals.plan();if(overlay?.dataset.phase==='arrival')audio?.play?.('turn');saveCheckpoint(null,true);};
   arrivals=arrivalPreview(allocationChanged);if(arrivals){arrivals.node.hidden=true;overlay.append(arrivals.node);}overlay.append(next);
   function revealMap(){
    transitionTimer=null;if(stopped||!overlay)return;
    cards.hidden=true;overlay.dataset.phase='arrival';transition.phase='arrival';
    title.textContent=own==='wizard'?[t('Спланируй вторжение','Сплануй вторгнення'),t('Сомкни кольцо','Зімкни кільце'),t('Окружи их','Оточи їх')][Math.min(index,2)]:[t('Встреть наступление','Зустрінь наступ'),t('Удержи рубеж','Утримай рубіж'),t('Не дай им пройти','Не дай їм пройти')][Math.min(index,2)];
    if(arrivals)arrivals.node.hidden=false;next.hidden=false;allocationChanged();title.focus({preventScroll:true});
   }
   next.onclick=()=>{
    if(chosen||stopped||overlay?.dataset.phase!=='arrival'||arrivals&&!arrivals.complete())return;
    chosen=true;queuedArrivalPlan=arrivals?.plan();if(selected)learned[own].push(selected);if(opponent)learned[other].push(opponent);
    transition=null;overlay.remove();overlay=null;index++;saveCheckpoint(null);launch();
   };
   const upgradeArt={sturdy:ROOT+'toy-stage-v3/skill-summon.png',doublecast:ROOT+'toy-stage-v3/skill-cast.png',burn:ROOT+'toy-upgrades-v2/hellfire.png','auto-raise':ROOT+'toy-upgrades-v2/immediate-raise.png','double-strike':ROOT+'toy-knight-abilities-v1/double-strike.jpg',horse:ROOT+'toy-knight-abilities-v1/horse.jpg',inspire:ROOT+'toy-knight-abilities-v1/inspire.jpg',sweep:ROOT+'toy-knight-abilities-v1/sweep.jpg','wide-magic':ROOT+'toy-upgrades-v3/wide-magic.jpg','life-drain':ROOT+'toy-upgrades-v3/life-drain.jpg',bombard:ROOT+'toy-upgrades-v3/bombard.jpg',renewal:ROOT+'toy-upgrades-v3/renewal.jpg'};
   for(const id of offer){const button=document.createElement('button');button.type='button';button.className='zg-toy-upgrade';button.dataset.upgrade=id;
    if(upgradeArt[id]){const art=document.createElement('img');art.className='zg-toy-upgrade-art';art.src=upgradeArt[id];art.alt='';art.draggable=false;art.width=240;art.height=140;button.append(art);}else{const emblem=document.createElement('span');emblem.className='zg-toy-upgrade-emblem';emblem.setAttribute('aria-hidden','true');emblem.textContent={'wide-magic':'◎','life-drain':'♥',bombard:'✦',renewal:'✧'}[id];button.append(emblem);}
    const name=document.createElement('strong'),desc=document.createElement('span');name.textContent=upgrades[id].name[lang];desc.textContent=upgrades[id].description[lang];button.append(name,desc);
    button.onclick=()=>{
     if(stopped||selected||overlay?.dataset.phase!=='upgrade')return;
     selected=id;transition.upgrade=id;transition.phase='arrival';saveCheckpoint(null,true);overlay.dataset.phase='selecting';
     for(const card of cards.children){card.disabled=true;card.dataset.selection=card===button?'chosen':'dismissed';}
     audio?.play?.('upgrade',{durationMs:760});
     if(config.reducedMotion||w.matchMedia?.('(prefers-reduced-motion: reduce)').matches)revealMap();else transitionTimer=setTimeout(revealMap,760);
    };cards.appendChild(button);
   }
   shell.appendChild(overlay);
   overlay.addEventListener?.('keydown',e=>{if(e.key!=='Tab')return;const buttons=[...overlay.querySelectorAll('button')].filter(b=>!b.disabled&&!b.hidden&&!b.closest('[hidden]')),first=buttons[0],last=buttons.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&(document.activeElement===last||document.activeElement===title)){e.preventDefault();first?.focus();}});
   if(!offer.length||transition.phase==='arrival')revealMap();else cards.firstElementChild?.focus({preventScroll:true});
  }
  function launch(){
   if(stopped)return;skipStage.hidden=!quickTest;skipStage.disabled=true;stageTestControl=null;const stage=stages[index],arrivalPlan=queuedArrivalPlan;queuedArrivalPlan=undefined;shell.style.backgroundImage='url("'+stage.background+'")';
   const entry=index===0?(config.role==='knight'?'home-toy-campaign-meadow-knight':'home-toy-meadow-inplay-wizard'):'home-toy-campaign-'+stage.id;
   let settled=false;
   const cancel=w.ZargotaToyStage.openBoard({...config,testControls:quickTest||config.testControls,onTestControls:updateStageTest,parent:shell,project,stage,stageId:stage.id,guaranteedArmy:config.guaranteedArmy!==false,layout:stageLayout(stage),flankArrivals,arrivalPlan,deferFinale:true,upgrades:{knight:[...learned.knight],wizard:[...learned.wizard]},carry,sound,audio,openingDialogueId:entry,resumeState:restored?.boardState,onCheckpoint:s=>saveCheckpoint(s),
    onSoundChange(value){if(stopped||settled)return;sound=value;audio?.setMuted(!sound);config.onSoundChange?.(value);},onClose(snapshot){if(stopped||settled)return;if(snapshot&&!config.cinematicFinale)saveCheckpoint(snapshot);settled=true;close();},
    onDefeat(){if(stopped||settled)return;settled=true;restartAfterDefeat();},
    onComplete(receipt){
     if(stopped||settled)return;settled=true;
     if(w.ZargotaToyBattleCore.playerDefeated?.(receipt.state,config.role)){restartAfterDefeat();return;}
     clearBoard();history.push({stageId:stage.id,saved:receipt.saved,lost:receipt.lost,outcome:receipt.outcome});
     const previousSouls=w.ZargotaToyBattleCore.soulCount?.(carry)??Math.max(0,Number(carry?.souls)||0);
     carry=receipt.state?w.ZargotaToyBattleCore.campaignCarry(receipt.state):carry;
     lastSoulGain=Math.max(0,(w.ZargotaToyBattleCore.soulCount?.(carry)??Math.max(0,Number(carry?.souls)||0))-previousSouls);
     Promise.resolve().then(()=>{if(stopped)return;if(receipt.outcome?.reason==='wizard-fallen'){final(receipt,true);}else if(index===3){const knight=receipt.state?.entities?.find(e=>e.id==='knight');if(receipt.outcome?.knightFallen||knight?.hp<=0||carry?.knightHp<=0)final(receipt);else prepareFinale(receipt);}else if(receipt.outcome?.knightFallen||carry?.knightHp===0)final(receipt);else showChoices();});
    }});
   if(stopped||settled)cancel?.();else boardStop=cancel;restored=null;
  }
  if(index===4)prepareFinale({saved:Number(carry?.escaped)||0,lost:Number(carry?.lost)||0,outcome:{remaining:Number(carry?.remaining)||0}});else if(restored?.choice)showChoices();else launch();return dispose;
 }
 w.ZargotaToyCampaign={open,stages,finaleStage,upgrades,choices,nodes,withDialogues};
})(window);
