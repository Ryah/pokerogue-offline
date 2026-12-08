const { chromium } = require('../pokerogue-src/node_modules/@playwright/test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

(async () => {
  const browser = await chromium.launch({headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader']});
  const context = await browser.newContext({viewport:{width:884,height:1104},hasTouch:true,isMobile:true,
    ...(fs.existsSync('pokerogue-src/browser-state.json') ? {storageState:'pokerogue-src/browser-state.json'} : {})});
  const page = await context.newPage();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    const settings=JSON.parse(localStorage.getItem('settings')||'{}');
    settings.meta={gameVersion:'1.12.2.2'};
    settings.general={...settings.general,enableTutorials:false};
    settings.audio={...settings.audio,enableAudio:false};
    localStorage.setItem('settings',JSON.stringify(settings));
    localStorage.setItem('offline-direct-touch','on');
  });
  await page.route('**/assets/*.js',async route=>{
    const response=await route.fetch();
    let body=(await response.text()).replace(/function installDirectTouch\((\w+)\)\s*\{/, '$&window.__touchTestGame=arguments[0];');
    if(body.includes('function initModifierTypes(')) body+='\n;window.__touchMakeHeldItem=(p,t)=>new AttackTypeBoosterModifierType(t,20).newModifier(p);';
    await route.fulfill({response,body});
  });
  await page.goto('http://127.0.0.1:4173/',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__touchTestGame?.scene.getScenes().some(s=>s.ui?.mode===1),null,{timeout:120000});
  const cdp=await context.newCDPSession(page);
  async function state() {return page.evaluate(()=>{
    const s=window.__touchTestGame.scene.getScenes().find(s=>s.ui),h=s.ui.getHandler();
    return {mode:s.ui.mode,name:h.constructor.name,cursor:h.cursor,scroll:h.scrollCursor,filter:h.filterMode,
      party:h.partyStarterIds,options:h.options?.map(o=>o.label),picked:window.__picked};
  });}
  async function point(field,dx=0,dy=0) {return page.evaluate(({field,dx,dy})=>{
    const s=window.__touchTestGame.scene.getScenes().find(s=>s.ui),h=s.ui.getHandler();
    const object=field.split('.').reduce((o,k)=>o[k],h),b=object.getBounds(),r=s.game.canvas.getBoundingClientRect();
    return {x:r.x+(b.centerX+dx*6)*r.width/1920,y:r.y+(b.centerY+dy*6)*r.height/1080};
  },{field,dx,dy});}
  async function drag(start,dy) {
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:start.x,y:start.y,id:1}]});
    for(let i=1;i<=12;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:start.x,y:start.y+dy*i/12,id:1}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await page.waitForTimeout(150);
  }
  async function mode(value,args=[]) {
    await page.evaluate(async ({value,args})=>{
      const s=window.__touchTestGame.scene.getScenes().find(s=>s.ui);
      await s.ui.setMode(value,...args);
    },{value,args});
    await page.waitForTimeout(350);
  }
  async function tapOption(index) {
    const p=await page.evaluate(index=>{
      const s=window.__touchTestGame.scene.getScenes().find(s=>s.ui),h=s.ui.getHandler();
      const p=h.optionSelectContainer.getWorldTransformMatrix().transformPoint(h.optionSelectText.x+15,h.optionSelectText.y+8+index*(114*h.scale-3));
      const r=s.game.canvas.getBoundingClientRect();return{x:r.x+p.x*r.width/1920,y:r.y+p.y*r.height/1080};
    },index);
    await page.touchscreen.tap(p.x,p.y);await page.waitForTimeout(500);
  }
  const results=[],cases=[];
  async function check(label,fn) {cases.push({label,fn});}
  await check('settings drag moves viewport immediately without changing values',async()=>{
    await mode(18);
    const before=await page.evaluate(()=>JSON.stringify(localStorage.getItem('settings')));
    await drag(await point('optionsBg',0,36),-150);
    assert.ok((await state()).scroll>=3,JSON.stringify(await state()));
    assert.equal(await page.evaluate(()=>JSON.stringify(localStorage.getItem('settings'))),before);
    await drag(await point('optionsBg',0,-36),250);
    assert.equal((await state()).scroll,0,'drag at top clamps instead of wrapping');
    const wheel=await point('optionsBg');
    await page.mouse.move(wheel.x,wheel.y);await page.mouse.wheel(0,180);await page.waitForTimeout(200);
    assert.ok((await state()).scroll>0,'mouse wheel scrolls the settings viewport');
    assert.equal(await page.evaluate(()=>JSON.stringify(localStorage.getItem('settings'))),before);
  });
  await check('long item-style menu scrolls and taps the visible absolute entry',async()=>{
    await page.evaluate(async()=>{
      const s=window.__touchTestGame.scene.getScenes().find(s=>s.ui);window.__picked=-1;
      await s.ui.setMode(15,{maxOptions:6,options:Array.from({length:28},(_,i)=>({label:`Test item ${i}`,keepOpen:true,handler:()=>{window.__picked=i;return true;}}))});
    });
    await drag(await point('optionSelectBg',0,24),-130);
    const after=await state();assert.ok(after.scroll>=2,JSON.stringify(after));
    assert.equal(after.picked,-1,'drag must not select item');
    await tapOption(1);assert.equal((await state()).picked,after.scroll+1);
    await page.evaluate(()=>{window.__picked=-1;});
    const start=await point('optionSelectBg');
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...start,id:1}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:start.x,y:start.y-22,id:1}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...start,id:1}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    assert.equal((await state()).picked,-1,'dragging back to origin must not become a tap');
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...start,id:1}]});
    await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
    assert.equal((await state()).picked,-1,'cancelled touch must not select');
    await tapOption(1);assert.equal((await state()).picked,(await state()).scroll+1,'tap works after cancellation');
    await page.evaluate(async()=>{
      const s=window.__touchTestGame.scene.getScenes().find(s=>s.ui);window.__picked=-1;
      await s.ui.setMode(18);
      await s.ui.setMode(15,{options:[{label:'Only item',keepOpen:true,handler:()=>{window.__picked=0;return true;}}]});
    });
    assert.equal((await state()).options.length,1,'short-list fixture is displayed');
    await drag(await point('optionSelectBg'),-120);
    assert.equal((await state()).scroll,0,'a short list cannot scroll below zero');
    assert.equal((await state()).picked,-1,'drag on short list must not activate its only item');
  });
  await check('starter grid scrolls then selects the tapped species and team member',async()=>{
    await tapOption(0);
    await page.waitForFunction(()=>window.__touchTestGame.scene.getScenes().find(s=>s.ui)?.ui.mode===15);
    await tapOption(0);
    await page.waitForFunction(()=>window.__touchTestGame.scene.getScenes().find(s=>s.ui)?.ui.mode===10);
    assert.equal((await state()).name,'StarterSelectUiHandler');
    // A new save has fewer than a page of unlocked starters. Seed a large collection in this isolated test only.
    await page.evaluate(()=>{
      const s=window.__touchTestGame.scene.getScenes().find(s=>s.ui);
      for(const entry of Object.values(s.gameData.dexData)) entry.caughtAttr|=149n;
      s.ui.getHandler().updateStarters();
    });
    await drag(await point('starterContainers.50.icon'),-130);
    assert.ok((await state()).scroll>=2,JSON.stringify(await state()));
    assert.equal((await state()).party.length,0,'grid drag does not add a Pokémon');
    await drag(await point('starterContainers.5.icon'),600);
    assert.equal((await state()).scroll,0);
    await page.touchscreen.tap(...Object.values(await point('starterContainers.0.icon')));
    await page.waitForTimeout(500);assert.equal((await state()).name,'OptionSelectUiHandler');
    await tapOption(0);assert.deepEqual((await state()).party,[1]);
    await page.touchscreen.tap(...Object.values(await point('partyIcons.0')));
    await page.waitForTimeout(500);assert.equal((await state()).name,'OptionSelectUiHandler','team icon opens that starter menu');
  });
  await check('real held-item bag scrolls, scroll arrows do not discard, and visible item taps stay aligned',async()=>{
    await page.evaluate(async()=>{
      const s=window.__touchTestGame.scene.getScenes().find(s=>s.ui);
      const species=s.ui.handlers[10].starterContainers[0].species;
      if(!s.getPlayerParty().length)s.getPlayerParty().push(s.addPlayerPokemon(species,5));
      if(!s.currentBattle)s.newBattle();
      const p=s.getPlayerParty()[0];
      s.modifiers=Array.from({length:18},(_,i)=>window.__touchMakeHeldItem(p,i));
      window.__discarded=-1;
      s.tryDiscardHeldItemModifier=(item)=>{window.__discarded=item.type.moveType;return true;};
      await s.ui.setMode(8,13);
    });
    await page.waitForTimeout(400);
    await page.touchscreen.tap(...Object.values(await point('partySlots.0')));
    await page.waitForTimeout(300);
    const origin=await page.evaluate(()=>{
      const s=window.__touchTestGame.scene.getScenes().find(s=>s.ui),h=s.ui.getHandler();
      return {scrollable:h.optionsScroll,total:h.optionsScrollTotal};
    });
    assert.ok(origin.scrollable,JSON.stringify(origin));
    await drag(await point('optionsBg',0,34),-140);
    const bag=await page.evaluate(()=>{
      const h=window.__touchTestGame.scene.getScenes().find(s=>s.ui).ui.getHandler();
      return {offset:h.optionsScrollCursor,options:h.options,discarded:window.__discarded};
    });
    assert.ok(bag.offset>=2,JSON.stringify(bag));assert.equal(bag.discarded,-1);
    async function optionPoint(index){return page.evaluate(index=>{
      const s=window.__touchTestGame.scene.getScenes().find(s=>s.ui),h=s.ui.getHandler();
      const p=h.optionsContainer.getWorldTransformMatrix().transformPoint(-30,-14-16*(h.options.length-1-index));
      const r=s.game.canvas.getBoundingClientRect();return{x:r.x+p.x*r.width/1920,y:r.y+p.y*r.height/1080};
    },index);}
    const scrollIndex=bag.options.indexOf(1001);
    assert.ok(scrollIndex>=0);
    await page.touchscreen.tap(...Object.values(await optionPoint(scrollIndex)));
    assert.equal(await page.evaluate(()=>window.__discarded),-1,'scroll arrow only scrolls');
    const selected=await page.evaluate(()=>window.__touchTestGame.scene.getScenes().find(s=>s.ui).ui.getHandler().options[1]);
    await page.touchscreen.tap(...Object.values(await optionPoint(1)));
    assert.equal(await page.evaluate(()=>window.__discarded),-1,'discard still requires confirmation');
    await page.waitForFunction(()=>window.__touchTestGame.scene.getScenes().find(s=>s.ui)?.ui.mode===14,null,{timeout:20000});
    await tapOption(0);
    assert.equal(await page.evaluate(()=>window.__discarded),selected,'correct visible bag item');
  });
  await check('Pokédex collection scrolls, dropdown scroll does not change filters, and tapped species opens',async()=>{
    await mode(29);
    await drag(await point('pokemonContainers.50.icon'),-130);
    assert.ok((await state()).scroll>=2,JSON.stringify(await state()));
    const expected=await page.evaluate(()=>window.__touchTestGame.scene.getScenes().find(s=>s.ui).ui.getHandler().pokemonContainers[5].species.speciesId);
    await page.touchscreen.tap(...Object.values(await point('pokemonContainers.5.icon')));
    await page.waitForFunction(()=>window.__touchTestGame.scene.getScenes().find(s=>s.ui)?.ui.mode===31,null,{timeout:20000});
    assert.equal((await state()).mode,31,'tap opens the Pokédex entry');
    const actual=await page.evaluate(()=>window.__touchTestGame.scene.getScenes().find(s=>s.ui).ui.getHandler().species?.speciesId);
    assert.equal(actual,expected);
    await mode(29);
    const filterIndex=await page.evaluate(()=>window.__touchTestGame.scene.getScenes().find(s=>s.ui).ui.getHandler().filterBar.columns.indexOf(2));
    await page.touchscreen.tap(...Object.values(await point(`filterBar.labels.${filterIndex}`)));
    const filterBefore=await page.evaluate(i=>{
      const h=window.__touchTestGame.scene.getScenes().find(s=>s.ui).ui.getHandler();
      return {values:JSON.stringify(h.filterBar.dropDowns[i].getVals()),offset:h.filterBar.dropDowns[i].firstShown};
    },filterIndex);
    await drag(await point(`filterBar.dropDowns.${filterIndex}.window`,0,30),-110);
    const filterAfter=await page.evaluate(i=>{
      const h=window.__touchTestGame.scene.getScenes().find(s=>s.ui).ui.getHandler();
      return {values:JSON.stringify(h.filterBar.dropDowns[i].getVals()),offset:h.filterBar.dropDowns[i].firstShown};
    },filterIndex);
    assert.ok(filterAfter.offset>filterBefore.offset,JSON.stringify(filterAfter));
    assert.equal(filterAfter.values,filterBefore.values,'dragging filter does not toggle options');
  });
  cases.sort((a,b)=>Number(b.label.startsWith('starter'))-Number(a.label.startsWith('starter')));
  for(const {label,fn} of cases) {
    if(process.env.TOUCH_SCROLL_CASE&&!label.startsWith('starter')&&!label.includes(process.env.TOUCH_SCROLL_CASE))continue;
    try {await fn();results.push({label,pass:true});console.log('PASS',label);}
    catch(e){results.push({label,pass:false,error:e.message});console.log('FAIL',label,e.message);}
  }
  console.log(JSON.stringify({results,pageErrors:errors}));
  await browser.close();
  assert.equal(errors.length,0,errors.join('\n'));
  assert.ok(results.every(r=>r.pass),'touch scrolling regressions');
})();
