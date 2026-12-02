(function(w){
 'use strict';
 const ART='assets/stories/portraits/';
 const BLACK='assets/stories/esteros/epilogue-black.svg';
 const OPENING_MUSIC='assets/stories/audio/esteros/the-last-of-us-main-menu-trimmed-v1.m4a';
 const mother=ART+'esteros-mother-v1/smile.png',child=ART+'esteros-meshchera-v1/09-neutral-tired.png';
 const pages=[
  {id:'home-toy-epilogue-thanks',speaker:'esteros-epilogue-mother',image:mother,text:'Спасибо тебе за игру. Мне было интересно.',textUk:'Дякую тобі за гру. Мені було цікаво.'},
  {id:'home-toy-epilogue-surprised',speaker:'esteros-epilogue-child',image:mother,text:'Я думал… ты расстроишься, что я выиграл.',textUk:'Я думав… ти засмутишся, що я виграв.'},
  {id:'home-toy-epilogue-answer',speaker:'esteros-epilogue-mother',image:mother,text:'Нет. Я рада, что мы сыграли.',textUk:'Ні. Я рада, що ми зіграли.'},
  {id:'home-toy-epilogue-child-thanks',speaker:'esteros-epilogue-child',image:child,imageRevealFrom:mother,text:'И тебе спасибо, мам.',textUk:'І тобі дякую, мамо.'},
  {id:'home-toy-epilogue-thought',speaker:'esteros-child-thoughts',image:child,text:'Как бы плохо ни было, мама всегда придумывала для меня другой мир. Там можно было ненадолго забыть обо всём.',textUk:'Хоч як було важко, мама завжди вигадувала для мене інший світ. Там можна було ненадовго забути про все.'},
  {id:'home-toy-epilogue-other-world',speaker:'esteros-child-thoughts',image:child,text:'Даже сейчас. Ей самой так тяжело, а она всё ещё старается, чтобы мне стало легче.',textUk:'Навіть зараз. Їй самій так важко, а вона досі намагається зробити так, щоб мені стало легше.'},
  {id:'home-toy-epilogue-free-heart',speaker:'esteros-child-thoughts',image:child,text:'Словно всё, что происходит с ней, не имеет власти над её сердцем.',textUk:'Наче все, що з нею відбувається, не має влади над її серцем.'},
  {id:'home-toy-epilogue-last-thought',speaker:'esteros-child-thoughts',image:child,text:'Она уже не может ходить. А душа её всё ещё летает.',textUk:'Вона вже не може ходити. А її душа досі літає.'},
  {id:'home-toy-epilogue-silent-smile',speaker:'esteros-epilogue-child',image:ART+'esteros-meshchera-v1/07-faint-smile.png',imageRevealFrom:child,toySilentEnding:true,text:'',textUk:''},
  {id:'home-toy-epilogue-loss',speaker:'esteros-epilogue-child',image:BLACK,toyBlackNarration:true,text:'Через неделю мамино сердце остановилось. Я ещё долго не мог поверить, что больше не услышу её голоса.',textUk:'Через тиждень мамине серце зупинилося. Я ще довго не міг повірити, що більше не почую її голосу.'},
  {id:'home-toy-epilogue-struggle',speaker:'esteros-epilogue-child',image:BLACK,toyBlackNarration:true,text:'Она боролась до конца.',textUk:'Вона боролася до кінця.'},
  {id:'home-toy-epilogue-paralysis',speaker:'esteros-epilogue-child',image:BLACK,toyBlackNarration:true,text:'К тому времени паралич уже сковал её лицо.',textUk:'На той час параліч уже скував її обличчя.'},
  {id:'home-toy-epilogue-written-smile',speaker:'esteros-epilogue-child',image:BLACK,toyBlackNarration:true,text:'На прощание она написала пальцем: «Я улыбаюсь».',textUk:'На прощання вона написала пальцем: «Я усміхаюся».'},
  {id:'home-toy-epilogue-heart',speaker:'esteros-epilogue-child',image:BLACK,toyBlackNarration:true,text:'Не знаю, смогла ли она оставить в моём сердце то, что хотела.',textUk:'Не знаю, чи змогла вона залишити в моєму серці те, що хотіла.'},
  {id:'home-toy-epilogue-uncertain',speaker:'esteros-epilogue-child',image:BLACK,toyBlackNarration:true,text:'Не знаю, есть ли там вообще место для чего-нибудь.',textUk:'Не знаю, чи є там узагалі місце для чогось.'}
 ];
 function speakers(project){project.speakers=project.speakers||{};Object.assign(project.speakers,{'esteros-epilogue-mother':{name:'Мама',nameUk:'Мама'},'esteros-epilogue-child':{name:'Эстерос',nameUk:'Естерос'}});}

 function decorateRoles(answers,lang){
  (answers||[]).forEach(({role,button})=>{
   if(!button||button.querySelector('.zg-toy-role-art'))return;
   const img=document.createElement('img');img.className='zg-toy-role-art';img.src='assets/stories/esteros/toy-stage-v2/'+role+'.png';img.alt='';
   const label=document.createElement('span');label.textContent=button.textContent;const lock=document.createElement('small');lock.className='zg-toy-role-lock';lock.textContent=lang==='uk'?'Недоступно':'Недоступно';button.replaceChildren(img,label,lock);button.classList.add('has-role-art');
  });
 }
 function prepare(project,role='wizard'){
  speakers(project);project.nodes=project.nodes||[];
  const ids=pages.map(p=>p.id);
  const nodes=pages.map((p,i)=>{
   const authored=project.nodes.find(n=>n.id===p.id)||{};
   const node={...p,...authored,kind:'dialogue',toyDialogue:false,toyEpilogue:true,showPortrait:false,portraitOverride:false,portrait:i===0?ART+'esteros-meshchera-v1/09-neutral-tired.png':p.image,image:p.image,branchOverride:true,textAnimation:'typewriter',textSpeed:34,slides:[],editorSceneId:'scene-esteros-family-hut',links:i<pages.length-1?[{id:p.id+'-next',to:ids[i+1],label:'Продолжить',labelUk:'Продовжити'}]:[],toyEpisodeEnd:i===pages.length-1};
   if(p.id==='home-toy-epilogue-loss'){if(['После этой недели мама умерла.','Через неделю мама умерла.'].includes(node.text))node.text=p.text;if(['Після цього тижня мама померла.','Через тиждень мама померла.'].includes(node.textUk))node.textUk=p.textUk;}
   const previousFarewell={'В последние дни она уже не могла улыбаться. Её лицо было парализовано.': 'К тому времени паралич уже сковал её лицо.', 'В останні дні вона вже не могла всміхатися. Її обличчя було паралізоване.': 'На той час параліч уже скував її обличчя.', 'Последнее, что она написала пальцем: «Я улыбаюсь».': 'На прощание она написала пальцем: «Я улыбаюсь».', 'Останнє, що вона написала пальцем: «Я усміхаюся».': 'На прощання вона написала пальцем: «Я усміхаюся».'};
   for(const key of ['text','textUk'])if(previousFarewell[node[key]])node[key]=previousFarewell[node[key]];
   if(p.id==='home-toy-epilogue-heart'){
    if(node.text==='Не знаю, смогла ли она что-то оставить в моём сердце.')node.text=p.text;
    if(node.textUk==='Не знаю, чи змогла вона щось залишити в моєму серці.')node.textUk=p.textUk;
   }
   if(p.id==='home-toy-epilogue-uncertain')for(const key of ['text','textUk'])if(node[key]==='Не знаю.')node[key]=p[key];
   return node;
  });
  // Existing text remains editable in the same episode nodes as every other conversation.
  project.nodes=project.nodes.filter(n=>!ids.includes(n.id)).concat(nodes);return ids[0];
 }
 function play(config={}){
  const parent=config.parent||document.body,project=config.project||{},uk=config.lang==='uk',t=(ru,ua)=>uk?ua:ru;
  speakers(project);
  const mixer=w.ZargotaStoryAudioMixer?.create(()=>{});mixer?.setSound(config.sound!==false);
  const shell=document.createElement('section');shell.className='zg-toy-epilogue';shell.tabIndex=-1;shell.setAttribute('aria-label',t('После игры','Після гри'));parent.append(shell);
  const backdrop=document.createElement('div');backdrop.className='zg-toy-epilogue-art';shell.append(backdrop);
  const timers=new Set();let stopped=false,dialogueStop=null,index=0;
  const later=(fn,ms)=>{const id=setTimeout(()=>{timers.delete(id);if(!stopped)fn();},ms);timers.add(id);};
  const nodes=pages.map(p=>({...p,kind:'dialogue',showPortrait:true,textAnimation:'typewriter',textSpeed:34,slides:[],links:[],...(project.nodes||[]).find(n=>n.id===p.id),showPortrait:false,portraitOverride:false}));
  const draft={...project,nodes:[...(project.nodes||[]).filter(n=>!nodes.some(p=>p.id===n.id)),...nodes]};
  function end(){
   config.music?.fade(1800);mixer?.stop(4000);
   dialogueStop?.();dialogueStop=null;
   dialogueStop=w.ZargotaStoryIntro?.playEnding(project,shell,()=>config.onComplete?.());
  }

  function next(){
   if(stopped)return;dialogueStop?.();dialogueStop=null;if(index>=nodes.length){end();return;}
   const node=nodes[index++];if(node.id==='home-toy-epilogue-loss')mixer?.command({action:'play',sound:OPENING_MUSIC,volume:.2,fadeInMs:3000,scope:'epilogue'});if(node.toySilentEnding){later(()=>{const old=backdrop.lastElementChild;old?.classList.remove('is-visible');const img=document.createElement('img');img.src=node.image;img.alt='';backdrop.append(img);later(()=>{old?.remove();img.classList.add('is-visible');later(()=>{backdrop.classList.add('is-black');config.music?.fade(3000);later(next,3000);},5000);},1600);},800);return;}const old=backdrop.lastElementChild,img=document.createElement('img');img.src=node.image;img.alt='';backdrop.append(img);
   if(node.imageRevealDark&&old)old.classList.remove('is-visible');
   const reveal=()=>{if(stopped)return;img.classList.add('is-visible');if(old){old.classList.remove('is-visible');later(()=>old.remove(),1300);}later(()=>{
    if(w.ZargotaCardEvents?.dialogue)dialogueStop=w.ZargotaCardEvents.dialogue(draft,node,shell,{lang:uk?'uk':'ru',continueLabel:t('Далее','Далі'),textEditing:config.textEditing},next);
    else{const line=document.createElement('button');line.className='zg-toy-epilogue-fallback';line.textContent=uk?node.textUk:node.text;line.onclick=()=>{line.remove();next();};shell.append(line);}
   },1100);};
   const ready=()=>node.imageRevealDark?later(reveal,1400):reveal();if(img.complete)ready();else{img.onload=ready;img.onerror=ready;}
  }
  later(next,350);
  return function stop(){if(stopped)return;stopped=true;timers.forEach(clearTimeout);timers.clear();dialogueStop?.();config.music?.stop();mixer?.dispose();shell.remove();};
 }
 w.ZargotaToyEpilogue={play,prepare,decorateRoles,pages,BLACK,OPENING_MUSIC};
})(window);
