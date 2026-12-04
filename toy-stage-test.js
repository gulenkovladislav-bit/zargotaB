(function () {
  'use strict';
  const byId = id => document.getElementById(id);
  const params = new URLSearchParams(location.hash.slice(1));
  const role = byId('test-role'), language = byId('test-language'), host = byId('test-host');
  const stageSelect=byId('test-stage');stageSelect.value=String(Math.max(0,Math.min(4,Number(params.get('stage'))||0)));
  const idle = byId('test-idle'), message = byId('test-message');
  let stopBoard = null, stopEditor = null, stopEpilogue = null, sound = true;
  const unlimited = byId('test-unlimited'); unlimited.checked = params.get('unlimited') === '1';
  role.value = params.get('role') === 'wizard' ? 'wizard' : 'knight';
  language.value = params.get('lang') === 'ru' ? 'ru' : 'uk';
  window.ZargotaI18n = { getLocale: () => language.value };
  const t = (ru, uk) => language.value === 'uk' ? uk : ru;
  function labels() {
    document.documentElement.lang = language.value;
    document.title = t('Заргота · Тест игры с мамой', 'Заргота · Тест гри з мамою');
    byId('test-title').textContent = t('Игра с мамой · четыре боя и финал', 'Гра з мамою · чотири бої та фінал');
    stageSelect.setAttribute('aria-label',t('Начать с этапа','Почати з етапу'));
    [...window.ZargotaToyCampaign.stages,window.ZargotaToyCampaign.finaleStage].forEach((stage,i)=>{stageSelect.options[i].textContent=stage.name[language.value==='uk'?1:0];});
    role.setAttribute('aria-label', t('Играть за', 'Грати за'));
    role.options[0].textContent = t('Рыцарь', 'Лицар');
    role.options[1].textContent = t('Волшебник', 'Чарівник');
    byId('test-unlimited-label').textContent = t('Без лимитов', 'Без лімітів');
    unlimited.title = t('Перезапускает поле: все фигурки доступны, действия и надежда не тратятся, цели не погибают.', 'Перезапускає поле: усі фігурки доступні, дії та надія не витрачаються, цілі не гинуть.');
    byId('test-edit').textContent=t('Редактировать локации','Редагувати локації');
    byId('test-edit').disabled=false;
    byId('test-edit').title='';
    byId('test-complete').textContent=t('Завершить этап','Завершити етап');
    byId('test-complete').title=t('Тест: оставшиеся жители уходят, рыцарь отступает; потери и армия сохраняются.','Тест: решта мешканців іде, лицар відступає; втрати й військо зберігаються.');
    byId('test-restart').textContent = t('Начать заново', 'Почати заново');
    byId('test-start').textContent = t('Начать выбранный этап', 'Почати обраний етап');
    byId('test-bar').setAttribute('aria-label', t('Настройки теста', 'Налаштування тесту'));
  }
  function remember() {
    const next = new URLSearchParams({ role: role.value, lang: language.value, unlimited: unlimited.checked ? '1' : '0',stage:stageSelect.value });
    history.replaceState(null, '', '#' + next.toString());
  }
  function endPreview(completed,receipt) {
    stopBoard?.(); stopBoard = null;
    if(receipt?.state?.finaleComplete){idle.hidden=true;host.style.background='#000';stopEpilogue=window.ZargotaToyEpilogue?.play({parent:host,project:window.ZargotaToyTestDialogue,role:role.value,lang:language.value,music:receipt.finaleMusic});if(!stopEpilogue)receipt.finaleMusic?.stop();return;}
    idle.hidden = false;
    message.textContent = completed
      ? t('Игра завершена. Можно повторить за другую сторону.', 'Гру завершено. Можна повторити за інший бік.')
      : t('Тест остановлен. Прохождение эпизода не изменено.', 'Тест зупинено. Проходження епізоду не змінено.');
    byId('test-start').focus();
  }
  function start() {
    stopEpilogue?.();stopEpilogue=null;
    stopEditor?.();stopEditor=null;
    stopBoard?.(); stopBoard = null;
    labels(); remember(); idle.hidden = true;byId('test-complete').disabled=true;byId('test-complete').onclick=null;
    stopBoard = window.ZargotaToyCampaign.open({
      finaleFilm:true,finaleReview:true,testControls:true,onTestControls(control){const button=byId('test-complete');button.disabled=!control.enabled;button.onclick=control.enabled?control.complete:null;},
      startIndex:Number(stageSelect.value),layouts:window.ZargotaToyLayouts.load(),
      parent: host, project:window.ZargotaToyTestDialogue, openingDialogueId:'home-toy-meadow-inplay-wizard', role: role.value, lang: language.value, sound, practice: unlimited.checked, ruleset:'interception',
      onClose: () => endPreview(false), onComplete: receipt => endPreview(true,receipt),
      onSoundChange: enabled => { sound = enabled; }
    });
  }
  function resize() {
    document.documentElement.style.setProperty('--test-bar-height', byId('test-bar').getBoundingClientRect().height + 'px');
  }
  byId('test-edit').onclick=()=>{const field=host.querySelector('.zg-toy-stage-field')?.getBoundingClientRect();const previewAspect=field?.height?field.width/field.height:window.ZargotaToyLayouts.previewAspect;stopBoard?.();stopBoard=null;idle.hidden=true;stopEditor=window.ZargotaToyLayoutEditor.open({previewAspect,previewAspects:{finale:host.clientWidth/host.clientHeight,battle:Number(stageSelect.value)===4?host.clientWidth/Math.max(260,host.clientHeight-208):previewAspect},lang:language.value,stageId:[...window.ZargotaToyCampaign.stages,window.ZargotaToyCampaign.finaleStage][Number(stageSelect.value)].id,layouts:window.ZargotaToyLayouts.load(),onTest(id){stageSelect.value=String([...window.ZargotaToyCampaign.stages,window.ZargotaToyCampaign.finaleStage].findIndex(s=>s.id===id));start();},onClose(){stopEditor=null;endPreview(false);}});};
  byId('test-restart').onclick = byId('test-start').onclick = start;
  role.onchange = language.onchange = unlimited.onchange = stageSelect.onchange = start;
  const observer = new ResizeObserver(resize); observer.observe(byId('test-bar'));
  window.addEventListener('pagehide', () => { stopBoard?.(); stopEditor?.(); observer.disconnect(); }, { once: true });
  labels(); resize(); start();
})();
