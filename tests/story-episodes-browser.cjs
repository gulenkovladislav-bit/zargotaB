const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'});try{
 const page=await browser.newPage({viewport:{width:1440,height:950}});
 await page.goto(pathToFileURL(path.resolve(__dirname,'..','index.html')).href);
 await page.waitForFunction(()=>window.zgStoryEditorOpen);
 await page.locator('#zg-data-loader-splash').waitFor({state:'hidden',timeout:60000});
 await page.getByRole('button',{name:/^(?:⚒ )?Мастерская$/}).click();
 await page.getByRole('button',{name:/Создание сюжета Сцена/}).click();
 await page.getByRole('combobox',{name:'Сюжет кампании',exact:true}).selectOption('vrotik-episode-1');
 await page.getByRole('button',{name:'▤ Эпизоды',exact:true}).click();
 await page.getByLabel('Название нового эпизода',{exact:true}).fill('Test episode');
 await page.getByRole('button',{name:'Создать эпизод',exact:true}).click();
 assert.equal(await page.evaluate(()=>zgStoryEditorProject().title),'Test episode');
 assert.equal(await page.evaluate(()=>zgStoryEditorProject().scene.tokens.length),0);
 await page.getByRole('button',{name:'▤ Эпизоды',exact:true}).click();
 const library=page.locator('#zg-story-episodes');
 await library.getByText('Шаблоны и архив',{exact:true}).click();
 const templateName=await page.evaluate(()=>ZargotaStoryCampaign.title);
 const rows=await library.locator('details .zg-episode-row').all();
 let templateOpened=false;
 for(const row of rows){
   if(await row.locator('input').inputValue()!==templateName)continue;
   await row.getByRole('button',{name:'Открыть',exact:true}).click();
   templateOpened=true;break;
 }
 assert.ok(templateOpened,'the original template is available in the library');
 assert.ok(await page.evaluate(()=>zgStoryEditorProject().scene.tokens.length)>0);
 await page.getByRole('combobox',{name:'Сюжет кампании',exact:true}).selectOption({label:'Test episode'});
 assert.equal(await page.evaluate(()=>zgStoryEditorProject().scene.tokens.length),0);
 console.log('Episode creation and scene isolation across project switches passed');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
