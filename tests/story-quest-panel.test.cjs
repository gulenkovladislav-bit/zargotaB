const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('story-player.js','utf8'),css=fs.readFileSync('story-player.css','utf8');
function element(){return {textContent:'',hidden:false,childNodes:[],replaceChildren(){this.childNodes=[];},appendChild(node){this.childNodes.push(node);}};}
const context={window:{ZargotaStoryQuests:{}},document:{createElement:element}};vm.createContext(context);
vm.runInContext(fs.readFileSync('story-sidequests.js','utf8'),context);
vm.runInContext(source.replace('  w.ZargotaStoryPlayer={','  w.questPanelTest={questLabel:questLabel,render:renderQuests,set:function(r,d,s){root=r;data=d;state=s;}};\n  w.ZargotaStoryPlayer={'),context);
const api=context.window.questPanelTest,title=element(),objective=element(),side=element();
const root={querySelector(selector){return {'[data-play-title]':title,'[data-play-objective]':objective,'[data-side-quests]':side}[selector];}};
function start(data,state={quests:{active:'',done:[]}}){title.textContent=api.questLabel('✧ ',data.quest||'');objective.textContent=api.questLabel('□ ',data.objective||'');api.set(root,data,state);api.render();}
start({});assert.equal(title.textContent,'');assert.equal(objective.textContent,'');assert.equal(side.hidden,true);
for(const value of ['','  ','\n\t'])assert.equal(api.questLabel('✓ ',value),'');
start({quest:'Путь',objective:'Дойти до реки'});assert.equal(title.textContent,'✧ Путь');assert.equal(objective.textContent,'□ Дойти до реки');
start({objective:'Дойти до реки'});assert.equal(title.textContent,'');assert.equal(objective.textContent,'□ Дойти до реки');
const main={quests:[{id:'q',title:'Задание',objective:'Найти книгу'}]};
start(main,{quests:{active:'q',done:[]}});assert.equal(title.textContent,'✧ Задание');assert.equal(objective.textContent,'□ Найти книгу');
start(main,{quests:{active:'',done:['q']}});assert.equal(objective.textContent,'✓ Найти книгу');
start({quests:[{id:'q',title:' ',objective:''}]},{quests:{active:'q',done:[]}});assert.equal(title.textContent,'');assert.equal(objective.textContent,'');
context.window.ZargotaI18n={getLocale:()=> 'uk'};
start({quests:[{id:'q',title:'Задание',titleUk:'Завдання',objectiveUk:'Знайти книгу'}]},{quests:{active:'q',done:[]}});
assert.equal(title.textContent,'✧ Завдання');assert.equal(objective.textContent,'□ Знайти книгу');
const secondary={quests:[{id:'side',kind:'side',title:'Помочь',titleUk:'Допомогти',steps:[]}]},state={quests:{active:'',done:[]},sideQuests:{side:{active:true,done:false,steps:[]}}};
start(secondary,state);assert.equal(title.textContent,'');assert.equal(objective.textContent,'');assert.equal(side.hidden,false);assert.equal(side.childNodes[0].textContent,'◇ Допомогти');
state.sideQuests.side.done=true;api.render();assert.equal(side.hidden,true);assert.equal(side.childNodes.length,0);
assert(source.includes("textContent=questLabel('✧ ',local(data,'quest'))"));assert(source.includes("textContent=questLabel('□ ',local(data,'objective'))"));
assert(source.includes("textContent=questLabel('□ ',local(current,'objective'))"));assert(source.includes("textContent=questLabel('✓ ',local(state,'objective')||local(data,'objective'))"));
assert(css.includes('.zg-story-quest:not(:has([data-play-title]:not(:empty),[data-play-objective]:not(:empty),[data-side-quests]:not([hidden]):not(:empty))){display:none}'));
console.log('PASS: empty quest text has no markers; legacy, active/completed, RU/UK and visible side quests remain intact; CSS hides only empty panels');
