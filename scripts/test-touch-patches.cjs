const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');
const root = path.resolve(__dirname, '..');
test('direct touch applies to pristine pinned source and is byte-idempotent', () => {
  const fixture = fs.mkdtempSync(path.join(root, 'pokerogue-src', 'touch-patch-test-'));
  const patch = fs.readFileSync(path.join(root, 'patches/all/node/direct-touch.js'), 'utf8');
  const files = [...patch.matchAll(/(?:edit|method|containerMethod)\('([^']+)'/g)].map(m=>m[1]);
  for (const file of files) {
    const dest = path.join(fixture, 'pokerogue-src', file);
    fs.mkdirSync(path.dirname(dest), {recursive:true});
    fs.writeFileSync(dest, cp.execFileSync('git', ['-C', path.join(root,'pokerogue-src'), 'show', `HEAD:${file}`]));
  }
  const moduleDir = path.join(fixture, 'new-files/src/system/offline');
  fs.mkdirSync(moduleDir, {recursive:true});
  for (const name of ['direct-touch.ts','touch-layout.ts']) fs.copyFileSync(path.join(root,'new-files/src/system/offline',name),path.join(moduleDir,name));
  const script = path.join(root,'patches/all/node/direct-touch.js');
  cp.execFileSync(process.execPath,[script],{cwd:fixture});
  const before = files.map(f=>fs.readFileSync(path.join(fixture,'pokerogue-src',f)));
  cp.execFileSync(process.execPath,[script],{cwd:fixture});
  files.forEach((f,i)=>assert.deepEqual(fs.readFileSync(path.join(fixture,'pokerogue-src',f)),before[i],f));
  const ui = fs.readFileSync(path.join(fixture,'pokerogue-src/src/ui/ui.ts'),'utf8');
  assert.ok(ui.includes('if (this.overlayActive) return false;'));
  assert.ok(ui.includes('handler.processTutorialInput(Button.ACTION)'));
});
