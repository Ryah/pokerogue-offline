#!/usr/bin/env node
// Direct selection lives in the owning handlers; all actions still pass through UI's guards.
const fs = require('fs');
const path = require('path');
const root = 'pokerogue-src';
function edit(file, change, marker = 'offline-direct-touch') {
  const target = path.join(root, file);
  const original = fs.readFileSync(target, 'utf8');
  if (original.includes(marker)) return;
  const eol = original.includes('\r\n') ? '\r\n' : '\n';
  const result = change(original.replace(/\r\n/g, '\n'));
  fs.writeFileSync(target, result.replace(/\n/g, eol));
}
function replace(src, anchor, text) {
  if (!src.includes(anchor)) throw new Error(`Direct touch anchor missing: ${anchor}`);
  return src.replace(anchor, text);
}
for (const name of ['direct-touch.ts', 'touch-layout.ts']) {
  fs.mkdirSync(path.join(root, 'src/system/offline'), { recursive: true });
  fs.copyFileSync(path.join('new-files/src/system/offline', name), path.join(root, 'src/system/offline', name));
}
edit('src/ui/handlers/ui-handler.ts', src => replace(src, '  abstract setup(): void;', `  // offline-direct-touch
  processPointer(_x: number, _y: number): boolean { return false; }

  abstract setup(): void;`));
edit('src/ui/ui.ts', src => replace(src, '  public processInput(button: Button): boolean {', `  // offline-direct-touch: preserve transition and tutorial input gates.
  public processPointer(x: number, y: number): boolean {
    if (this.overlayActive) return false;
    const handler = this.getHandler();
    if (handler instanceof AwaitableUiHandler && handler.tutorialActive) {
      return handler.processTutorialInput(4);
    }
    return handler.processPointer(x, y);
  }

  public processInput(button: Button): boolean {`).replace('import type { Button }', 'import { Button }').replace('handler.processTutorialInput(4)', 'handler.processTutorialInput(Button.ACTION)'));
function method(file, code) {
  edit(file, src => {
    const classStart = src.indexOf('export class ') >= 0 ? src.indexOf('export class ') : src.indexOf('export abstract class ');
    const brace = src.indexOf('{', classStart);
    if (brace < 0) throw new Error(`Class missing: ${file}`);
    const buttonImport = src.includes('import { Button }') ? '' : 'import { Button } from "#enums/buttons";\n';
    return buttonImport + 'import { localPoint, touchHit } from "#system/offline/direct-touch";\n' + src.slice(0, brace + 1)
      + '\n  // offline-direct-touch\n  override processPointer(x: number, y: number): boolean {\n' + code + '\n  }\n' + src.slice(brace + 1);
  });
}
method('src/ui/handlers/base-option-select-ui-handler.ts', `
    if (!touchHit(this.optionSelectBg, x, y)) return false;
    const p = localPoint(this.optionSelectContainer, x, y);
    const row = Math.floor((p.y - this.optionSelectText.y) / (114 * this.scale - 3));
    if (row < 0 || row >= this.maxOptions || !this.options[row + this.scrollCursor]?.selectable) return false;
    if (this.blockInput) return false;
    this.setCursor(row);
    return this.getUi().processInput(Button.ACTION);`);
method('src/ui/handlers/command-ui-handler.ts', `
    if (touchHit(this.teraButton, x, y, 2)) {
      this.setCursor(Command.TERA);
      return this.getUi().processInput(Button.ACTION);
    }
    const p = localPoint(this.commandsContainer, x, y);
    if (p.x < -8 || p.x > 100 || p.y < -3 || p.y > 32) return false;
    this.setCursor((p.x >= 48 ? 1 : 0) + (p.y >= 14 ? 2 : 0));
    return this.getUi().processInput(Button.ACTION);`);
method('src/ui/handlers/fight-ui-handler.ts', `
    const p = localPoint(this.movesContainer, x, y);
    if (p.x < -10 || p.x > 222 || p.y < -3 || p.y > 32) return false;
    const index = (p.x >= 106 ? 1 : 0) + (p.y >= 14 ? 2 : 0);
    const phase = globalScene.phaseManager.getCurrentPhase();
    if (!phase.is("CommandPhase") || index >= phase.getPokemon().getMoveset().length) return false;
    this.setCursor(index);
    return this.getUi().processInput(Button.ACTION);`);
method('src/ui/handlers/ball-ui-handler.ts', `
    if (touchHit(this.cancelText, x, y, 2)) return this.getUi().processInput(Button.CANCEL);
    if (!touchHit(this.pokeballSelectBg, x, y)) return false;
    const p = localPoint(this.pokeballSelectContainer, x, y);
    const row = Math.floor((p.y - this.optionsText.y) / (96 * this.scale));
    if (row < 0 || row >= this.pokeballImages.length) return false;
    this.setCursor(row);
    return this.getUi().processInput(Button.ACTION);`);
method('src/ui/handlers/starter-select-ui-handler.ts', `
    if (this.blockInput) return false;
    const filter = this.filterBar.processPointer(x, y);
    if (filter >= 0) {
      this.filterBarCursor = filter;
      this.setFilterMode(true);
      return true;
    }
    if (this.filterBar.openDropDown) return false;
    const p = localPoint(this.partyColumn, x, y);
    if (p.x >= teamWindowX && p.x <= teamWindowX + teamWindowWidth && p.y >= 158 && p.y <= 177) {
      return this.getUi().processInput(Button.SUBMIT);
    }
    for (let index = 0; index < this.partyStarterIds.length; index++) {
      if (touchHit(this.partyIcons[index], x, y)) {
        this.setFilterMode(false);
        this.startCursorObj.setVisible(false);
        this.randomCursorObj.setVisible(false);
        this.cursorObj.setVisible(false);
        this.partyIconsCursorIndex = index;
        this.movePartyIconsCursor(index);
        return this.getUi().processInput(Button.ACTION);
      }
    }
    // The visible starter containers are recycled as the box scrolls.
    for (let index = 0; index < this.starterContainers.length; index++) {
      const item = this.starterContainers[index];
      if (!item.visible) continue;
      const point = localPoint(item, x, y);
      if (point.x < -1 || point.x >= 17 || point.y < 0 || point.y >= 17) continue;
      this.setFilterMode(false);
      this.startCursorObj.setVisible(false);
      this.randomCursorObj.setVisible(false);
      this.partyCursorObj.setVisible(false);
      this.cursorObj.setVisible(true);
      this.setCursor(index);
      return this.getUi().processInput(Button.ACTION);
    }
    return false;`);
method('src/ui/handlers/party-ui-handler.ts', `
    if (this.optionsMode) {
      if (!touchHit(this.optionsBg, x, y)) return false;
      const p = localPoint(this.optionsContainer, x, y);
      const index = this.options.length - 1 - Math.floor((-p.y - 6) / 16);
      if (index < 0 || index >= this.options.length) return false;
      this.setCursor(index);
      return this.getUi().processInput(Button.ACTION);
    }
    for (let i = 0; i < this.partySlots.length; i++) {
      if (touchHit(this.partySlots[i], x, y)) {
        this.setCursor(i);
        return this.getUi().processInput(Button.ACTION);
      }
    }
    if (touchHit(this.partyCancelButton, x, y)) return this.getUi().processInput(Button.CANCEL);
    return false;`);
method('src/ui/handlers/modifier-select-ui-handler.ts', `
    for (const [row, items] of [[1, this.options], ...this.shopOptionsRows.map((items, i) => [this.shopOptionsRows.length - i + 1, items])] as [number, typeof this.options][]) {
      for (let i = 0; i < items.length; i++) {
        if (touchHit(items[i], x, y)) {
          this.setRowCursor(row);
          this.setCursor(i);
          return this.getUi().processInput(Button.ACTION);
        }
      }
    }
    for (const [i, item] of [this.rerollButtonContainer, this.transferButtonContainer, this.checkButtonContainer, this.lockRarityButtonContainer].entries()) {
      if (touchHit(item, x, y)) {
        this.setRowCursor(0);
        this.setCursor(i);
        return this.getUi().processInput(Button.ACTION);
      }
    }
    return false;`);
method('src/ui/settings/base-settings-ui-handler.ts', `
    if (this.tabMenu.processPointer(x, y)) return true;
    for (let i = this.scrollCursor; i < Math.min(this.uiItems.length, this.scrollCursor + this.rowsToDisplay); i++) {
      for (let j = 0; j < this.optionValueLabels[i].length; j++) {
        if (touchHit(this.optionValueLabels[i][j], x, y, 2)) {
          this.setCursor(i - this.scrollCursor);
          this.setOptionCursor(i, j, true);
          return true;
        }
      }
      if (touchHit(this.settingLabels[i], x, y, 2)) {
        this.setCursor(i - this.scrollCursor);
        return this.getUi().processInput(Button.ACTION);
      }
    }
    return false;`);
method('src/ui/handlers/target-select-ui-handler.ts', `
    for (const index of this.targets) {
      const pokemon = globalScene.getField()[index];
      if (pokemon && (touchHit(pokemon.getSprite(), x, y, 8) || touchHit(pokemon.getBattleInfo(), x, y))) {
        this.setCursor(index);
        return this.getUi().processInput(Button.ACTION);
      }
    }
    return false;`);
method('src/ui/handlers/summary-ui-handler.ts', `
    if (this.transitioning) return false;
    if (!this.moveSelect && touchHit(this.tabSprite, x, y)) {
      const p = localPoint(this.summaryContainer, x, y);
      const page = Math.max(0, Math.min(2, Math.floor((p.x - this.tabSprite.x) / (this.tabSprite.displayWidth / 3))));
      this.setCursor(page);
      return true;
    }
    for (const [i, item] of (this.moveRowsContainer?.list ?? []).entries()) {
      if (touchHit(item, x, y)) {
        if (!this.moveSelect) {
          this.setCursor(Page.MOVES);
          this.getUi().processInput(Button.ACTION);
        }
        this.setCursor(i);
        return this.getUi().processInput(Button.ACTION);
      }
    }
    return false;`);
method('src/ui/handlers/egg-list-ui-handler.ts', `
    for (const [i, icon] of this.eggIcons.entries()) {
      if (touchHit(icon, x, y)) { this.setCursor(i); return true; }
    }
    return false;`);
method('src/ui/handlers/pokedex-ui-handler.ts', `
    if (this.blockInput) return false;
    const filter = this.filterBar.processPointer(x, y);
    if (filter >= 0) { this.filterBarCursor = filter; this.setFilterMode(true); return true; }
    if (this.filterBar.openDropDown || this.showingTray) return false;
    for (const [i, item] of this.pokemonContainers.entries()) {
      if (touchHit(item, x, y)) {
        this.setFilterMode(false);
        this.setFilterTextMode(false);
        this.setCursor(i);
        return this.getUi().processInput(Button.ACTION);
      }
    }
    return false;`);
method('src/ui/handlers/challenges-select-ui-handler.ts', `
    if (this.tabMenu.processPointer(x, y)) return true;
    if (touchHit(this.startText, x, y, 2)) return this.getUi().processInput(Button.SUBMIT);
    for (const [i, row] of this.challengeLabels.entries()) {
      if (touchHit(row.leftArrow, x, y, 2)) {
        this.setCursor(i); return this.getUi().processInput(Button.LEFT);
      }
      if (touchHit(row.rightArrow, x, y, 2) || touchHit(row.value, x, y, 2)) {
        this.setCursor(i); return this.getUi().processInput(Button.RIGHT);
      }
      if (touchHit(row.label, x, y, 2)) { this.setCursor(i); return true; }
    }
    return false;`);
method('src/ui/handlers/egg-gacha-ui-handler.ts', `
    if (this.transitioning) return false;
    if (touchHit(this.eggGachaOptionSelectBg, x, y)) {
      const p = localPoint(this.eggGachaOptionsContainer, x, y);
      const row = Math.floor((p.y - (this.eggGachaOptionSelectBg.y - this.eggGachaOptionSelectBg.height + 9)) / (96 * this.scale));
      if (row < 0 || row > 5) return false;
      this.setCursor(row);
      return this.getUi().processInput(Button.ACTION);
    }
    for (const [i, item] of this.gachaContainers.entries()) {
      if (touchHit(item, x, y)) { this.setGachaCursor(i); return true; }
    }
    return false;`);
method('src/ui/handlers/run-history-ui-handler.ts', `
    for (let i = this.scrollCursor; i < Math.min(this.runs.length, this.scrollCursor + this.maxRows); i++) {
      if (touchHit(this.runs[i], x, y)) {
        this.setCursor(i - this.scrollCursor);
        return this.getUi().processInput(Button.ACTION);
      }
    }
    return false;`);
// Containers used by multiple screens expose a pointer API without adding global listeners.
function containerMethod(file, code) {
  edit(file, src => {
    const start = src.indexOf('export class ');
    const brace = src.indexOf('{', start);
    return 'import { localPoint, touchHit } from "#system/offline/direct-touch";\n'
      + src.slice(0, brace + 1) + '\n  // offline-direct-touch\n' + code + '\n' + src.slice(brace + 1);
  });
}
containerMethod('src/ui/containers/tab-menu.ts', `
  public processPointer(x: number, y: number): boolean {
    for (const [index, title] of this.headerTitles.entries()) {
      if (touchHit(title, x, y, 2)) {
        this.setIndex(index);
        this.onChangeCallback(index);
        return true;
      }
    }
    return false;
  }`);
containerMethod('src/ui/containers/filter-bar.ts', `
  public processPointer(x: number, y: number): number {
    if (this.openDropDown) {
      const dropdown = this.dropDowns[this.lastCursor];
      for (const [i, item] of dropdown.options.entries()) {
        if (touchHit(item, x, y, 1)) {
          dropdown.setCursor(i);
          this.toggleOptionState();
          return this.lastCursor;
        }
      }
    }
    for (const [i, label] of this.labels.entries()) {
      if (touchHit(label, x, y, 1)) {
        this.setCursor(i);
        this.toggleDropDown(i);
        return i;
      }
    }
    return -1;
  }`);
method('src/ui/handlers/save-slot-select-ui-handler.ts', `
    for (let i = this.scrollCursor; i < Math.min(this.sessionSlots.length, this.scrollCursor + SLOTS_ON_SCREEN); i++) {
      if (touchHit(this.sessionSlots[i], x, y)) {
        this.setCursor(i - this.scrollCursor);
        return this.getUi().processInput(Button.ACTION);
      }
    }
    return false;`);
method('src/ui/handlers/message-ui-handler.ts', `
    if (touchHit(this.message, x, y, 6) || (y > globalScene.game.canvas.height * 0.72)) {
      return this.getUi().processInput(Button.ACTION);
    }
    return false;`);
edit('src/main.ts', src => {
  src = replace(src, 'import { version }', 'import { installDirectTouch } from "#system/offline/direct-touch";\nimport { version }');
  return replace(src, '  game.sound.pauseOnBlur = isMobile();', `  // offline-direct-touch
  installDirectTouch(game);
  game.sound.pauseOnBlur = isMobile();`);
});
edit('index.css', src => src.replaceAll('body:has(> #touchControls.visible)', 'html:not([data-direct-touch="true"]) body:has(> #touchControls.visible)') + `
/* offline-direct-touch: reserve a real game viewport, never transform a fitted parent. */
html, body { width: 100%; height: 100%; overflow: hidden; }
body { padding-bottom: env(safe-area-inset-bottom, 0px); }
html[data-direct-touch="true"] #touchControls,
html[data-direct-touch="true"] #configToolbar { display: none !important; }
#direct-touch-toolbar { position: fixed; bottom: env(safe-area-inset-bottom, 0px); left: env(safe-area-inset-left, 0px); right: env(safe-area-inset-right, 0px); display: flex; justify-content: center; gap: 4px; padding: 4px; z-index: 1000; background: #28222f; }
#direct-touch-toolbar button, #direct-touch-more button { min-height: 44px; padding: 8px 10px; border: 1px solid #998ca5; border-radius: 6px; background: #484050; color: #fff; font: 14px system-ui, sans-serif; cursor: pointer; touch-action: manipulation; }
#direct-touch-toolbar button:focus-visible, #direct-touch-more button:focus-visible { outline: 3px solid #fff; outline-offset: -3px; }
#direct-touch-more { position: fixed; bottom: calc(56px + env(safe-area-inset-bottom, 0px)); right: env(safe-area-inset-right, 0px); z-index: 1001; max-width: min(360px, 100vw); max-height: 60vh; overflow-y: auto; display: flex; flex-wrap: wrap; gap: 6px; padding: 8px; background: #28222f; box-sizing: border-box; }
#direct-touch-more[hidden] { display: none; }
html[data-direct-touch="false"] #direct-touch-toolbar { left: auto; top: 0; bottom: auto; opacity: .85; }
`);
console.log('Direct touch and responsive viewport installed.');
