const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync('story-intro.js', 'utf8');

function playback(locale, extra = {}, timelines = [], options = {}) {
  const elements = [];
  let frame, done = false;
  function element(tag) {
    const node = {
      tag, children: [], style: {}, classList: {add() {}, remove() {}},
      append(...children) { this.children.push(...children); },
      appendChild(child) { this.append(child); },
      setAttribute() {}, querySelector() { return null; },
      focus() {}, remove() {}
    };
    elements.push(node);
    return node;
  }
  const context = {
    window: {ZargotaI18n: {getLocale: () => locale}},
    document: {createElement: element},
    navigator: {userActivation: {isActive: true}},
    matchMedia: () => ({matches: false}),
    performance: {now: () => 0},
    requestAnimationFrame: callback => { frame = callback; return 1; },
    cancelAnimationFrame() {}
  };
  vm.runInNewContext(source, context);
  const intro = {
    enabled: true, sound: false, titleMs: 1000, revealMs: 400,
    place: 'Место RU', placeUk: 'Місце UK',
    title: 'Название RU', titleUk: 'Назва UK',
    time: 'Время RU', timeUk: 'Час UK', ...extra
  };
  context.window.ZargotaStoryIntro.play({intro,timelines}, element('main'), () => {}, () => { done = true; }, options);
  return {
    art: elements.find(node => node.tag === 'img'),
    opacity: () => Number(elements.find(node => node.className === 'zg-intro-title').style.opacity),
    at(time) {
      frame(time);
      return {
        label: elements.find(node => node.tag === 'small').textContent,
        text: elements.find(node => node.tag === 'h1').textContent,
        done
      };
    }
  };
}

for (const locale of ['ru', 'uk']) {
  const legacy = playback(locale);
  const absent = playback(locale, {region:'  ', regionUk:'  ', character: '  ', characterUk: '  '});
  for (const time of [100, 1100, 2100, 3100, 3400]) {
    assert.deepEqual(absent.at(time), legacy.at(time), 'empty character must not change legacy cards or timing');
  }
  assert.equal(legacy.at(3400).done, true);
  const withCharacter = playback(locale, {character: 'ЛинИн', characterUk: 'ЛінІн'});
  assert.equal(withCharacter.at(100).label, locale === 'uk' ? 'Місце' : 'Место');
  assert.deepEqual(withCharacter.at(1100), {
    label: 'Персонаж', text: locale === 'uk' ? 'ЛінІн' : 'ЛинИн', done: false
  });
  assert.equal(withCharacter.at(2100).label, locale === 'uk' ? 'Епізод' : 'Эпизод');
  assert.equal(withCharacter.at(3100).label, locale === 'uk' ? 'Час' : 'Время');
  assert.equal(withCharacter.at(3400).done, false);
  assert.equal(withCharacter.at(4400).done, true);
}
assert.equal(playback('uk', {character: 'ЛинИн'}).at(1100).text, 'ЛинИн');
for(const locale of ['ru','uk']) {
  const title = playback(locale, {region:'Верхземье',regionUk:'Верхзем’я',place:'Дорогоград',placeUk:'Дорогоград',character:'Лин’Ин',characterUk:'Лін’Ін',time:'',timeUk:''});
  assert.equal(title.at(100).text,locale==='uk'?'Верхзем’я':'Верхземье');
  assert.equal(title.at(1100).text,'Дорогоград');
  assert.equal(title.at(2100).label,'Персонаж');
  assert.equal(title.at(3100).label,locale==='uk'?'Епізод':'Эпизод');
  assert.equal(title.at(4400).done,true);
}
assert.equal(playback('uk',{region:'Верхземье'}).at(100).text,'Верхземье');
const montage=playback('ru',{timelineId:'intro-film',dialogueId:''},[{id:'intro-film',cues:[
  {kind:'image',at:5,src:'hair.png',fit:'contain'},
  {kind:'image',at:0,src:'window.png',fit:'contain'}
]}]);
assert.equal(montage.art.src,'window.png','title reveal must use first timeline shot, not final scene backdrop');
assert.match(montage.art.style.cssText,/object-fit:contain/);
console.log('PASS: optional RU/UK region and character cards, legacy timing, timeline opening image');

const audio={currentTime:7.8};
const synced=playback('ru',{region:'Region',place:'Place',character:'Лин’Ин',title:'Title',time:'',titleMs:3200,firstTitleFadeMs:2800,titleFadeMs:1408,syncToAmbience:true},[],{getAudio:()=>audio,audioStart:7.8});
audio.currentTime=9.2;synced.at(100000);assert(Math.abs(synced.opacity()-.5)<1e-8,'first fade is 2800ms despite wall-clock delay');
audio.currentTime=16.999;assert.equal(synced.at(100001).text,'Place');
audio.currentTime=17;assert.equal(synced.at(100002).text,'Лин’Ин');assert.equal(synced.opacity(),0);
audio.currentTime=17.704;synced.at(100003);assert(Math.abs(synced.opacity()-.5)<1e-8,'other fades are 1408ms');
audio.currentTime=18.408;synced.at(100004);assert(Math.abs(synced.opacity()-1)<1e-8);
audio.currentTime=20.2;synced.at(100005);assert(Math.abs(synced.opacity()-1)<1e-8,'original 1792ms hold retained');
console.log('PASS: name starts at audio 17.000s; doubled fades preserve original hold');

const fullAudio={currentTime:0};
const slow=playback('ru',{region:'Region',place:'Place',character:'Лин’Ин',title:'Её империя',time:'',titleMs:4000,firstTitleFadeMs:3200,titleFadeMs:3200,titleGapMs:580,syncToAmbience:true},[],{audio:fullAudio,audioStart:0});
fullAudio.currentTime=1.6;slow.at(99999);assert.equal(slow.opacity(),.5);
fullAudio.currentTime=6.5;slow.at(99999);assert.equal(slow.opacity(),0,'dark pause between titles');
fullAudio.currentTime=13.8;assert.equal(slow.at(99999).text,'Лин’Ин');assert.equal(slow.opacity(),0);
fullAudio.currentTime=17;assert.equal(slow.at(99999).text,'Лин’Ин');assert.equal(slow.opacity(),1);
fullAudio.currentTime=19;slow.at(99999);assert.equal(slow.opacity(),1,'name briefly holds');
fullAudio.currentTime=23.9;assert.equal(slow.at(99999).text,'Её империя');assert.equal(slow.opacity(),1);
console.log('PASS: untrimmed audio, 3.2s fades, dark pauses, name fully visible at 17s, episode title follows');
