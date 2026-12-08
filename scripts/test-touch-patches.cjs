const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const root = path.resolve(__dirname, '..');
test('direct touch applies to pristine pinned source and is byte-idempotent', () => {
  const fixture = fs.mkdtempSync(path.join(root, 'pokerogue-src', 'touch-patch-test-'));
  const scripts=['direct-touch.js','direct-touch-scrolling.js'];
  const patch=scripts.map(name=>fs.readFileSync(path.join(root,'patches/all/node',name),'utf8')).join('\n');
  const files=[...new Set([...patch.matchAll(/(?:edit|method|methods|patch|scroll|containerMethod)\('([^']+)'/g)].map(m=>m[1]))];
  for (const file of files) {
    const dest = path.join(fixture, 'pokerogue-src', file);
    fs.mkdirSync(path.dirname(dest), {recursive:true});
    const fromWrapper=path.join(root,'new-files',file);
    const tracked=cp.spawnSync('git',['-C',path.join(root,'pokerogue-src'),'show',`HEAD:${file}`]);
    if(tracked.status===0) fs.writeFileSync(dest,tracked.stdout);
    else if(fs.existsSync(fromWrapper)) fs.copyFileSync(fromWrapper,dest);
    else throw new Error(`Missing pristine fixture: ${file}`);
  }
  const moduleDir = path.join(fixture, 'new-files/src/system/offline');
  fs.mkdirSync(moduleDir, {recursive:true});
  for (const name of ['direct-touch.ts','touch-layout.ts']) fs.copyFileSync(path.join(root,'new-files/src/system/offline',name),path.join(moduleDir,name));
  const apply=()=>scripts.forEach(name=>cp.execFileSync(process.execPath,[path.join(root,'patches/all/node',name)],{cwd:fixture}));
  apply();
  const before = files.map(f=>fs.readFileSync(path.join(fixture,'pokerogue-src',f)));
  apply();
  files.forEach((f,i)=>assert.deepEqual(fs.readFileSync(path.join(fixture,'pokerogue-src',f)),before[i],f));
  const ui = fs.readFileSync(path.join(fixture,'pokerogue-src/src/ui/ui.ts'),'utf8');
  assert.ok(ui.includes('if (this.overlayActive) return false;'));
  assert.ok(ui.includes('handler.processTutorialInput(Button.ACTION)'));
  assert.ok(ui.includes('handler.processPointerScroll(x, y, rows)'));
});
