const { chromium } = require('../pokerogue-src/node_modules/@playwright/test');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({headless:true, args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader']});
  const fs = require('fs');
  const context = await browser.newContext({ viewport:{width:884,height:1104},hasTouch:true,isMobile:true,
    ...(fs.existsSync('pokerogue-src/browser-state.json')?{storageState:'pokerogue-src/browser-state.json'}:{}) });
  const page = await context.newPage();
  await page.addInitScript(()=>{if(!localStorage.getItem('settings'))localStorage.setItem('settings',JSON.stringify({meta:{gameVersion:'1.12.2.2'},audio:{enableAudio:false}}));});
  page.on('pageerror', e => console.log('PAGE ERROR', e.message));
  page.on('console', e => { if(e.type()==='error') console.log('CONSOLE',e.text().slice(0,300)); });
  page.on('requestfailed', r => console.log('REQUEST FAILED',r.url(),r.failure()?.errorText));
  await page.route('**/assets/*.js', async route => {
    const response = await route.fetch();
    let body = await response.text();
    body = body.replace(/function installDirectTouch\((\w+)\)\s*\{/, '$&window.__touchTestGame=arguments[0];');
    await route.fulfill({response,body});
  });
  await page.goto('http://127.0.0.1:4173/', {waitUntil:'domcontentloaded',timeout:60000});
  await page.waitForSelector('canvas',{timeout:180000});
  await page.waitForTimeout(12000);
  if (!process.env.TOUCH_LAYOUT_ONLY) {
  for (let i=0;i<40;i++) {
    const info = await page.evaluate(()=>{
      const s=window.__touchTestGame?.scene?.getScenes().find(s=>s.ui); const h=s?.ui?.getHandler();
      return {handler:h?.constructor.name, mode:s?.ui?.mode, text:h?.message?.text, options:h?.options?.map(o=>o.label),pending:h?.awaitingActionInput};
    });
    console.log('STEP',JSON.stringify(info));
    if(info.handler==='TitleUiHandler') break;
    if(info.options?.length) {
      const pos=await page.evaluate(()=>{
        const s=window.__touchTestGame.scene.getScenes().find(s=>s.ui),h=s.ui.getHandler();
        const p=h.optionSelectContainer.getWorldTransformMatrix().transformPoint(h.optionSelectText.x+15,h.optionSelectText.y+8);
        const r=s.game.canvas.getBoundingClientRect();return{x:r.x+p.x*r.width/1920,y:r.y+p.y*r.height/1080};
      });
      await page.touchscreen.tap(pos.x,pos.y);
    } else {
      const r=await page.locator('canvas').boundingBox(); await page.touchscreen.tap(r.x+r.width*.45,r.y+r.height*.88);
    }
    await page.waitForTimeout(1000);
  }
  console.log(await page.evaluate(async () => {
    const s = window.__touchTestGame?.scene?.getScenes().find(s=>s.ui);
    return {title:document.title, canvas:document.querySelector('canvas')?.getBoundingClientRect().toJSON(), mode:s?.ui?.mode,handler:s?.ui?.getHandler()?.constructor.name,
      texts:s?.children?.list?.filter(x=>x.type==='Text').map(x=>x.text), body:document.body.innerText.slice(-600)};
  }));
  await page.screenshot({path:'pokerogue-src/touch-probe.png'});
  await context.storageState({path:'pokerogue-src/browser-state.json'});
  async function info() { return page.evaluate(()=>{
    const s=window.__touchTestGame?.scene?.getScenes().find(s=>s.ui),h=s?.ui?.getHandler();
    return {handler:h?.constructor.name,options:h?.options?.map(o=>o.label),text:h?.message?.text,party:h?.partyStarterIds,cursor:h?.cursor};
  }); }
  async function tapOption(index) {
    const p=await page.evaluate(index=>{
      const s=window.__touchTestGame.scene.getScenes().find(s=>s.ui),h=s.ui.getHandler();
      const p=h.optionSelectContainer.getWorldTransformMatrix().transformPoint(h.optionSelectText.x+15,h.optionSelectText.y+8+index*(114*h.scale-3));
      const r=s.game.canvas.getBoundingClientRect();return{x:r.x+p.x*r.width/1920,y:r.y+p.y*r.height/1080};
    },index);
    await page.touchscreen.tap(p.x,p.y); await page.waitForTimeout(1500);
  }
  await tapOption(0); console.log('NEW GAME',await info());
  for(let i=0;i<24;i++) {
    const state=await info(); console.log('PLAY',JSON.stringify(state));
    if(state.handler==='StarterSelectUiHandler') break;
    if(state.options?.length) await tapOption(0);
    else {await page.getByRole('button',{name:'Confirm',exact:true}).click();await page.waitForTimeout(1500);}
  }
  console.log('STARTERS',await info());
  for(let i=0;i<35;i++) {
    const active = await page.evaluate(()=>window.__touchTestGame.scene.getScenes().find(s=>s.ui)?.ui.getHandler()?.tutorialActive);
    if(!active) break;
    const r=await page.locator('canvas').boundingBox(); await page.touchscreen.tap(r.x+r.width*.45,r.y+r.height*.88);
    await page.waitForTimeout(1200);
  }
  await page.screenshot({path:'pokerogue-src/starter-probe.png'});
  if((await info()).handler==='StarterSelectUiHandler') {
    const p=await page.evaluate(()=>{
      const s=window.__touchTestGame.scene.getScenes().find(s=>s.ui),h=s.ui.getHandler();
      const b=h.starterContainers[0].icon.getBounds(),r=s.game.canvas.getBoundingClientRect();
      return{x:r.x+b.centerX*r.width/1920,y:r.y+b.centerY*r.height/1080};
    });
    await page.touchscreen.tap(p.x,p.y); await page.waitForTimeout(1500); console.log('TAPPED STARTER',await info());
    await tapOption(0); console.log('ADDED',await info());
    await page.getByRole('button',{name:'Start',exact:true}).click();await page.waitForTimeout(1500); console.log('START RUN',await info());
    await page.screenshot({path:'pokerogue-src/run-probe.png'});
    for(let i=0;i<40;i++) {
      const state=await info(); console.log('BATTLE',JSON.stringify(state));
      if(state.handler==='CommandUiHandler') break;
      if(state.options?.length) await tapOption(0);
      else {await page.getByRole('button',{name:'Confirm',exact:true}).click();await page.waitForTimeout(1200);}
    }
    if((await info()).handler==='CommandUiHandler') {
      const p=await page.evaluate(()=>{
        const s=window.__touchTestGame.scene.getScenes().find(s=>s.ui),h=s.ui.getHandler();
        const p=h.commandsContainer.getWorldTransformMatrix().transformPoint(12,8),r=s.game.canvas.getBoundingClientRect();
        return{x:r.x+p.x*r.width/1920,y:r.y+p.y*r.height/1080};
      });
      await page.touchscreen.tap(p.x,p.y);await page.waitForTimeout(1200); console.log('FIGHT',await info());
      await page.screenshot({path:'pokerogue-src/fight-probe.png'});
      const move=await page.evaluate(()=>{
        const s=window.__touchTestGame.scene.getScenes().find(s=>s.ui),h=s.ui.getHandler();
        const p=h.movesContainer.getWorldTransformMatrix().transformPoint(128,8),r=s.game.canvas.getBoundingClientRect();
        return{x:r.x+p.x*r.width/1920,y:r.y+p.y*r.height/1080};
      });
      await page.touchscreen.tap(move.x,move.y);
      assert.equal(await page.evaluate(()=>window.__touchTestGame.scene.getScenes().find(s=>s.ui).currentBattle.turnCommands[0]?.cursor),1,'tap chose second move');
      await page.waitForTimeout(1500); console.log('USED SECOND MOVE',await info());
    }
  }
  }
  for(const [width,height] of [[320,640],[884,1104],[1104,884],[2208,1840],[1920,1080]]) {
    await page.setViewportSize({width,height});
    await page.waitForFunction(({width})=>{
      const c=document.querySelector('canvas').getBoundingClientRect(),t=document.querySelector('#direct-touch-toolbar').getBoundingClientRect();
      return c.width>0&&Math.abs(c.width/c.height-16/9)<.001&&c.x>=-.5&&c.y>=-.5&&c.bottom<=t.top+.5&&document.documentElement.scrollWidth<=width;
    },{width},{timeout:10000});
    const b=await page.evaluate(()=>{
      const c=document.querySelector('canvas').getBoundingClientRect(),t=document.querySelector('#direct-touch-toolbar').getBoundingClientRect();
      return {x:c.x,y:c.y,width:c.width,height:c.height,bottom:c.bottom,barTop:t.top,scroll:document.documentElement.scrollWidth};
    });
    assert.ok(Math.abs(b.width/b.height-16/9)<.001);
    assert.ok(b.x>=-.5&&b.y>=-.5&&b.bottom<=b.barTop+.5&&b.scroll<=width, JSON.stringify({width,height,...b}));
    console.log('VIEWPORT PASS',width,height);
  }
  await page.getByRole('button',{name:'More',exact:true}).click();
  await page.getByRole('button',{name:'Use classic controls',exact:true}).click();
  assert.equal(await page.locator('html').getAttribute('data-direct-touch'),'false');
  await page.reload({waitUntil:'domcontentloaded'}); await page.waitForSelector('#direct-touch-toolbar',{timeout:120000});
  assert.equal(await page.locator('html').getAttribute('data-direct-touch'),'false','classic mode persisted');
  await page.getByRole('button',{name:'More',exact:true}).click();
  await page.getByRole('button',{name:'Use direct touch',exact:true}).click();
  assert.equal(await page.locator('html').getAttribute('data-direct-touch'),'true');
  console.log('PERSISTENCE PASS');
  await browser.close();
})();
