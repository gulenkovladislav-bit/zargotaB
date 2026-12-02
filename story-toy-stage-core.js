(function(w){
  'use strict';
  // The finale reads the day's balance; its visual fill never awards points.
  function result(run,resolveConfig){
    var recorded=run?.esterosResolve?.hope,initial=resolveConfig?.initialHope;
    var value=Number.isFinite(recorded)?recorded:Number.isFinite(initial)?initial:3;
    var hope=Math.max(0,Math.min(6,Math.round(value)));
    return {hope:hope,fatalism:6-hope,role:hope===6?'knight':'wizard'};
  }
  function canChoose(run,resolveConfig,role){
    return result(run,resolveConfig).role===role;
  }
  function preparePrelude(project){
    const config=project?.minigames?.strawStory;
    if(!config?.enabled)return project;
    // Household preambles only. In-location conversations remain authored.
    for(const id of [config.knightNodeId,config.wizardNodeId]){
      if([config.knightBoardNodeId,config.wizardBoardNodeId].includes(id))continue;
      const node=project.nodes?.find(n=>n.id===id);if(!node)continue;
      node.slides=(node.slides||[]).filter(page=>!['esteros-toy-knight','esteros-toy-wizard'].includes(page.speaker));
      for(const page of [node,...node.slides]){
        if(page.text==='Расправляю складку на мешковине. Между нами ложится тропа; у её края — три маленькие фигурки.')page.text='Расправляю складку на мешковине. Между нами ложится тропа; у её края — маленькие фигурки жителей.';
        if(page.textUk==='Розправляю складку на мішковині. Між нами лягає стежка; біля її краю — три маленькі фігурки.')page.textUk='Розправляю складку на мішковині. Між нами лягає стежка; біля її краю — маленькі фігурки мешканців.';
      }
    }
    return project;
  }
  w.ZargotaToyStageCore={result:result,canChoose:canChoose,preparePrelude:preparePrelude};
})(window);
