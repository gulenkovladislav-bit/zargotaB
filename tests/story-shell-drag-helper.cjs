// Drive the actual stone with a grabbed offset, rather than invoking the hit handler.
async function hit(page,keyboard=false){
 if(keyboard){await page.locator('.zg-shell-hammer').focus();await page.keyboard.press('Space');await page.waitForTimeout(210);return;}
 const h=await page.locator('.zg-shell-hammer').boundingBox(),s=await page.locator('.zg-shell-stage').boundingBox();
 const grab={x:h.x+h.width*.5,y:h.y+h.height*.5};
 const tip={x:h.x+h.width*.22,y:h.y+h.height*.70};
 const go=async(x,y,steps=3)=>page.mouse.move(grab.x+x-tip.x,grab.y+y-tip.y,{steps});
 await page.mouse.move(grab.x,grab.y);await page.mouse.down();
 const mark=await page.locator('.zg-shell-cross').boundingBox();
 await go(s.x+s.width*1.25,s.y+s.height*.15,5);
 await page.waitForTimeout(100);
 await go(mark.x+mark.width/2,mark.y+mark.height/2,3);
 await page.mouse.up();await page.waitForTimeout(350);
}
module.exports={hit};
