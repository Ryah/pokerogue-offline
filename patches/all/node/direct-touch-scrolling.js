#!/usr/bin/env node
// Explicit scrolling APIs keep dragging independent from keyboard cursor navigation.
const fs = require('node:fs');
const path = require('node:path');
const marker = 'offline-touch-scroll-v2';
function patch(file, transform) {
  const target=path.join('pokerogue-src',file), original=fs.readFileSync(target,'utf8');
  if(original.includes(marker)) return;
  const eol=original.includes('\r\n')?'\r\n':'\n';
  fs.writeFileSync(target,transform(original.replace(/\r\n/g,'\n')).replace(/\n/g,eol));
}
function methods(file, code, upgrade=src=>src) {
  patch(file,src=>{
    src=upgrade(src);
    const match=/export (?:abstract )?class [^{]+\{/.exec(src);
    if(!match)throw new Error(`Missing class in ${file}`);
    const index=match.index+match[0].length;
    const imports=src.includes('import { localPoint, touchHit }')?'':'import { localPoint, touchHit } from "#system/offline/direct-touch";\n';
    return imports+src.slice(0,index)+`\n  // ${marker}\n`+code+'\n'+src.slice(index);
  });
}
function scroll(file, code, step=16, upgrade, pointer='') {
  methods(file,`  override getPointerScrollStep(_x: number, _y: number): number { return ${step}; }
  override processPointerScroll(x: number, y: number, rows: number): boolean {
${code}
  }
${pointer}`,upgrade);
}
function replaceRequired(src,from,to){
  if(!src.includes(from))throw new Error(`Direct scroll upgrade anchor missing: ${from}`);
  return src.replace(from,to);
}
methods('src/ui/handlers/ui-handler.ts',`  getPointerScrollStep(_x: number, _y: number): number { return 16; }
  processPointerScroll(_x: number, _y: number, _rows: number): boolean { return false; }`);
methods('src/ui/ui.ts',`  public processPointerScroll(x: number, y: number, rows: number): boolean {
    if (this.overlayActive || !Number.isInteger(rows) || rows === 0) return false;
    const handler = this.getHandler();
    if (handler instanceof AwaitableUiHandler && handler.tutorialActive) return false;
    return handler.processPointerScroll(x, y, rows);
  }`);
scroll('src/ui/settings/base-settings-ui-handler.ts',`
    if (!touchHit(this.optionsBg, x, y)) return false;
    const offset = Math.max(0, Math.min(Math.max(0, this.uiItems.length - this.rowsToDisplay), this.scrollCursor + rows));
    const changed = this.setScrollCursor(offset);
    this.setCursor(Math.max(0, Math.min(this.cursor, this.uiItems.length - offset - 1)));
    return changed;`);
scroll('src/ui/settings/base-control-settings-ui-handler.ts',`
    if (!touchHit(this.optionsBg, x, y)) return false;
    const offset = Math.max(0, Math.min(Math.max(0, this.optionValueLabels.length - this.rowsToDisplay), this.scrollCursor + rows));
    const changed = this.setScrollCursor(offset);
    this.setCursor(Math.max(0, Math.min(this.cursor, this.optionValueLabels.length - offset - 1)));
    return changed;`);
scroll('src/ui/handlers/base-option-select-ui-handler.ts',`
    if (this.blockInput || !touchHit(this.optionSelectBg, x, y)) return false;
    const offset = Math.max(0, Math.min(Math.max(0, this.options.length - this.maxOptions), this.scrollCursor + rows));
    const changed = this.setScrollCursor(offset);
    this.repeatInput = false;
    return changed;`,16,src=>src.replace('this.setCursor(row);','this.setCursor(row);\n    this.repeatInput = false;'));
scroll('src/ui/handlers/starter-select-ui-handler.ts',`
    if (this.blockInput) return false;
    if (this.filterBar.openDropDown) return this.filterBar.processPointerScroll(x, y, rows);
    const p = localPoint(this.starterSelectContainer, x, y);
    if (p.x < speciesContainerX || p.x > speciesContainerX + 175 || p.y < filterBarHeight + 1 || p.y > 178) return false;
    const offset = Math.max(0, Math.min(Math.max(0, Math.ceil(this.filteredStarterIds.length / COLUMNS) - ROWS), this.scrollCursor + rows));
    if (offset === this.scrollCursor) return false;
    this.setFilterMode(false);
    this.startCursorObj.setVisible(false); this.randomCursorObj.setVisible(false); this.partyCursorObj.setVisible(false);
    this.cursorObj.setVisible(true);
    this.scrollCursor = offset;
    this.updateScroll();
    this.setCursor(Math.max(0, Math.min(this.cursor, this.filteredStarterIds.length - offset * COLUMNS - 1)));
    return true;`,'this.filterBar.openDropDown ? 9 : 17');
scroll('src/ui/handlers/pokedex-ui-handler.ts',`
    if (this.blockInput) return false;
    if (this.filterBar.openDropDown) return this.filterBar.processPointerScroll(x, y, rows);
    if (this.showingTray) return false;
    const p = localPoint(this.starterSelectContainer, x, y);
    if (p.x < speciesContainerX || p.x > speciesContainerX + 175 || p.y < filterBarHeight + 1 || p.y > 178) return false;
    const offset = Math.max(0, Math.min(Math.max(0, Math.ceil(this.filteredPokemonData.length / 9) - 9), this.scrollCursor + rows));
    if (offset === this.scrollCursor) return false;
    this.setFilterMode(false); this.setFilterTextMode(false);
    this.scrollCursor = offset;
    this.updateScroll();
    this.setCursor(Math.max(0, Math.min(this.cursor, this.filteredPokemonData.length - offset * 9 - 1)));
    return true;`,'this.filterBar.openDropDown ? 9 : 17',src=>replaceRequired(src,'    const filter = this.filterBar.processPointer(x, y);',`    if (this.showingTray) {
      for (const [i, item] of this.trayContainers.entries()) {
        if (touchHit(item, x, y)) {
          this.setTrayCursor(i);
          return this.getUi().processInput(Button.ACTION);
        }
      }
      return false;
    }
    const filter = this.filterBar.processPointer(x, y);`));
scroll('src/ui/handlers/party-ui-handler.ts',`
    if (this.blockInput || this.pendingPrompt || !this.optionsMode || !this.optionsScroll || !touchHit(this.optionsBg, x, y)) return false;
    const offset = Math.max(0, Math.min(Math.max(0, this.optionsScrollTotal - 8), this.optionsScrollCursor + rows));
    if (offset === this.optionsScrollCursor) return false;
    this.optionsScrollCursor = offset;
    this.updateOptions();
    // Keep a real item selected; never activate Scroll/Cancel while dragging.
    this.optionsCursor = this.options[0] === PartyOption.SCROLL_UP ? 1 : 0;
    this.setOptionsCursor(this.optionsCursor);
    return true;`,16,src=>{
      src=replaceRequired(src,'if (this.optionsMode) {','if (this.blockInput || this.pendingPrompt) return false;\n    if (this.optionsMode) {');
      return replaceRequired(src,'      this.setCursor(index);',`      if (this.options[index] === PartyOption.SCROLL_UP || this.options[index] === PartyOption.SCROLL_DOWN) {
        return this.processPointerScroll(x, y, this.options[index] === PartyOption.SCROLL_UP ? -1 : 1);
      }
      this.setCursor(index);`);
    });
scroll('src/ui/handlers/save-slot-select-ui-handler.ts',`
    if (!touchHit(this.sessionSlotsContainer, x, y)) return false;
    const offset = Math.max(0, Math.min(SESSION_SLOTS_COUNT - SLOTS_ON_SCREEN, this.scrollCursor + rows));
    globalScene.tweens.killTweensOf(this.sessionSlotsContainer);
    return this.setScrollCursor(offset, this.cursor + this.scrollCursor);`,76);
scroll('src/ui/handlers/run-history-ui-handler.ts',`
    if (!this.runs?.length || !touchHit(this.runsContainer, x, y)) return false;
    const offset = Math.max(0, Math.min(Math.max(0, this.runs.length - this.maxRows), this.scrollCursor + rows));
    globalScene.tweens.killTweensOf(this.runsContainer);
    return this.setScrollCursor(offset);`,56);
scroll('src/ui/handlers/challenges-select-ui-handler.ts',`
    if (!touchHit(this.optionsBg, x, y)) return false;
    const offset = Math.max(0, Math.min(Math.max(0, this.getFilteredChallenges().length - MAX_ROWS_TO_DISPLAY), this.scrollCursor + rows));
    this.deactivateStartCursor();
    const changed = this.setScrollCursor(offset);
    this.updateText();
    return changed;`);
scroll('src/ui/handlers/achvs-ui-handler.ts',`
    if (!touchHit(this.iconsBg, x, y)) return false;
    return this.setScrollCursor(Math.max(0, Math.min(Math.max(0, Math.ceil(this.currentTotal / this.COLS) - this.ROWS), this.scrollCursor + rows)));`,19);
scroll('src/ui/handlers/game-stats-ui-handler.ts',`
    if (!touchHit(this.statsContainer, x, y)) return false;
    return this.setCursor(Math.max(0, Math.min(this.maxCursorPos, this.cursor + rows)));`);
scroll('src/ui/handlers/update-available-ui-handler.ts',`
    const p = localPoint(this.container, x, y);
    if (p.y < BODY_Y || p.y > BODY_Y + BODY_H) return false;
    return this.manualScroll(rows * 16);`);
methods('src/ui/utils/scrollable-grid-helper.ts',`  public selectPointer(index: number): boolean {
    if (index < 0 || index + this.getItemOffset() >= this.totalElements) return false;
    return this.setCursor(index);
  }
  public scrollRows(rows: number): boolean {
    const max = Math.max(0, Math.ceil(this.totalElements / this.COLUMNS) - this.ROWS);
    return this.setScrollCursor(Math.max(0, Math.min(max, this.scrollCursor + rows)));
  }`);
scroll('src/ui/handlers/egg-list-ui-handler.ts',`
    const p = localPoint(this.eggListContainer, x, y);
    if (p.x < 107 || p.x > 319 || p.y < 1 || p.y > 179) return false;
    return this.scrollGridHandler.scrollRows(rows);`,18,src=>replaceRequired(src,'this.setCursor(i); return true;','this.scrollGridHandler.selectPointer(i); return true;'));
scroll('src/ui/handlers/egg-summary-ui-handler.ts',`
    const p = localPoint(this.summaryContainer, x, y);
    if (p.x < iconContainerX || p.x > 319 || p.y < 0 || p.y > 179) return false;
    return this.scrollGridHandler.scrollRows(rows);`,18,undefined,`  override processPointer(x: number, y: number): boolean {
    for (const [i, item] of this.pokemonContainers.entries()) {
      if (touchHit(item, x, y)) return this.scrollGridHandler.selectPointer(i);
    }
    return false;
  }`);
methods('src/ui/containers/filter-bar.ts',`  public processPointerScroll(x: number, y: number, rows: number): boolean {
    if (!this.openDropDown || this.lastCursor < 0) return false;
    return this.dropDowns[this.lastCursor].scrollRows(x, y, rows);
  }`);
// DropDownLabel and DropDownOption precede DropDown in the same source file.
patch('src/ui/containers/dropdown.ts',src=>{
  const anchor='export class DropDown extends Phaser.GameObjects.Container {';
  if(!src.includes(anchor))throw new Error('DropDown declaration missing');
  return 'import { touchHit } from "#system/offline/direct-touch";\n'+src.replace(anchor,anchor+`
  // ${marker}
  public scrollRows(x: number, y: number, rows: number): boolean {
    if (!touchHit(this.window, x, y)) return false;
    const offset = Math.max(0, Math.min(Math.max(0, this.totalOptions - this.shownOptions), this.firstShown + rows));
    if (offset === this.firstShown) return false;
    this.firstShown = offset;
    // Relayout only. HYBRID filters must not select a generation just because it was dragged.
    this.setLabels(offset);
    const selectedVisible = this.cursor >= offset && this.cursor < offset + this.shownOptions;
    this.cursorObj.setVisible(selectedVisible);
    if (selectedVisible) this.cursorObj.y = this.options[this.cursor].y + 3.5;
    return true;
  }
`);
});
console.log('Direct list/grid drag scrolling installed.');
