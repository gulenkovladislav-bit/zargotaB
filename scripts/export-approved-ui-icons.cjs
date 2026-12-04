'use strict';
// Deterministic slicing/resizing of ImageGen's alpha exports. Does not remove backgrounds.
const fs = require('node:fs');
const path = require('node:path');
const sharp = require('/Applications/ChatGPT.app/Contents/Resources/cua_node/lib/node_modules/sharp');
const root = path.resolve(__dirname, '..');
const art = path.join(root, 'docs/art-references/action-icons-20261204');
const out = path.join(root, 'images/ui/brush-v2');
const sources = {
  actions: 'exec-95a113a3-056a-4300-8515-0042d70ae08b.png',
  grasp: 'exec-56a7c526-b656-4a47-a9eb-a2b91ccd33eb.png',
  impact: 'exec-8ba76775-3414-4fb8-b792-d92b129c75d0.png',
  additional: 'exec-dff6fb28-7379-4f7e-97ed-147cff360452.png'
};
const generated = process.argv[2];
const jobs = [
  ['actions/long', 'actions', [0, 0, .4, 1], 'Длинное действие', 'Довга дія'],
  ['actions/short', 'grasp', [0, 0, 1, 1], 'Короткое действие', 'Коротка дія'],
  ['actions/reaction', 'actions', [.65, 0, 1, 1], 'Реакция', 'Реакція']
];
const impacts = [
  ['damage','Урон','Шкода'],['aoe','Область','Область'],['control','Контроль','Контроль'],['defense','Защита','Захист'],
  ['heal','Исцеление','Зцілення'],['buff','Усиление','Посилення'],['debuff','Ослабление','Послаблення'],['move','Движение','Рух'],
  ['info','Информация','Інформація'],['illusion','Иллюзии','Ілюзії'],['support','Вспомогательные','Допоміжні'],['summon','Призыв','Заклик'],
  ['transform','Трансформация','Перетворення'],['necro','Некромантия','Некромантія'],['curse','Проклятия','Прокляття'],['risk','Риск','Ризик']
];
const ys = [0,.27,.49,.70,1];
impacts.forEach(([key,ru,uk], i) => {const c=i%4,r=Math.floor(i/4);jobs.push(['categories/'+key,'impact',[c/4,ys[r],(c+1)/4,ys[r+1]],ru,uk]);});
const bonuses = [
  ['folio-slot','Место для фолианта','Місце для фоліанта'],['codex-slot','Место для кодекса','Місце для кодексу'],['ritual-slot','Место для обряда','Місце для обряду'],
  ['charge','Заряд','Заряд'],['recovery','Восстановление','Відновлення'],['concentration','Концентрация','Концентрація'],
  ['range','Дальность','Дальність'],['targets','Число целей','Кількість цілей'],['duration','Длительность','Тривалість']
];
const by=[.27,.51,.75,1];
bonuses.forEach(([key,ru,uk],i)=>{const c=i%3,r=Math.floor(i/3);jobs.push(['bonuses/'+key,'additional',[c/3,by[r],(c+1)/3,by[r+1]],ru,uk]);});
async function main(){
  fs.mkdirSync(path.join(art,'alpha-sources'),{recursive:true});
  for(const [key,file] of Object.entries(sources)){
    const target=path.join(art,'alpha-sources',key+'.png');
    if(!fs.existsSync(target)){
      if(!generated)throw Error('Supply ImageGen output folder on first export');
      fs.copyFileSync(path.join(generated,file),target);
    }
  }
  const manifest=[];
  for(const [key,source,rect,ru,uk] of jobs){
    const input=path.join(art,'alpha-sources',source+'.png');
    const meta=await sharp(input).metadata();
    if(!meta.hasAlpha)throw Error('Missing alpha: '+source);
    const left=Math.round(rect[0]*meta.width),top=Math.round(rect[1]*meta.height);
    const width=Math.round(rect[2]*meta.width)-left,height=Math.round(rect[3]*meta.height)-top;
    const {data,info}=await sharp(input).extract({left,top,width,height}).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    let x0=width,y0=height,x1=-1,y1=-1;
    for(let y=0;y<height;y++)for(let x=0;x<width;x++)if(data[(y*width+x)*4+3]>16){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
    if(x1<0)throw Error('Empty icon: '+key);
    const file=path.join(out,key+'.png');fs.mkdirSync(path.dirname(file),{recursive:true});
    await sharp(data,{raw:info}).extract({left:x0,top:y0,width:x1-x0+1,height:y1-y0+1})
      .resize(224,224,{fit:'inside'}).extend({top:16,bottom:16,left:16,right:16,background:{r:0,g:0,b:0,alpha:0}})
      .resize(256,256,{fit:'contain',background:{r:0,g:0,b:0,alpha:0}}).png().toFile(file);
    const stat=await sharp(file).stats();if(stat.channels[3].min!==0||stat.channels[3].max!==255)throw Error('Invalid alpha: '+key);
    manifest.push({key,ru,uk,path:'images/ui/brush-v2/'+key+'.png',source:'docs/art-references/action-icons-20261204/alpha-sources/'+source+'.png',rect});
  }
  fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify({version:'2026-12-04',icons:manifest},null,2)+'\n');
  console.log('Exported '+manifest.length+' transparent 256px icons. Existing damage/stat/source PNGs reused unchanged.');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
