import { globalScene } from "#app/global-scene";
import { Button } from "#enums/buttons";
import { fitGame } from "#system/offline/touch-layout";
import type Phaser from "phaser";

/** Test positions in an object's own coordinates, including its UI parents' scales. */
export function localPoint(object: Phaser.GameObjects.Container, x: number, y: number) {
  return object.getWorldTransformMatrix().applyInverse(x, y);
}

export function touchHit(object: any, x: number, y: number, padding = 0): boolean {
  if (!object?.visible || !object.getBounds) return false;
  for (let parent = object.parentContainer; parent; parent = parent.parentContainer) {
    if (!parent.visible) return false;
  }
  const bounds = object.getBounds();
  return x >= bounds.x - padding && x <= bounds.right + padding
    && y >= bounds.y - padding && y <= bounds.bottom + padding;
}

/** Install once per game, with scene-independent DOM controls surviving scene resets. */
export function installDirectTouch(game: Phaser.Game): void {
  if (!game.isBooted) {
    game.events.once("ready", () => installDirectTouch(game));
    return;
  }
  let direct = true;
  try { direct = localStorage.getItem("offline-direct-touch") !== "off"; } catch { /* storage unavailable */ }
  const bar = document.createElement("nav");
  bar.id = "direct-touch-toolbar";
  bar.setAttribute("aria-label", "Game touch controls");
  const more = document.createElement("div");
  more.id = "direct-touch-more";
  more.hidden = true;
  const send = (button: Button) => {
    if (!globalScene?.uiInputs) return;
    globalScene.inputMethod = "touch";
    globalScene.uiInputs.getActionsKeyDown()[button]?.();
    globalScene.uiInputs.getActionsKeyUp()[button]?.();
  };
  const add = (parent: HTMLElement, label: string, action: () => void) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.addEventListener("click", action);
    parent.append(button);
    return button;
  };
  add(bar, "Back", () => send(Button.CANCEL));
  add(bar, "Menu", () => send(Button.MENU));
  add(bar, "Confirm", () => send(Button.ACTION));
  add(bar, "Start", () => send(Button.SUBMIT));
  const moreButton = add(bar, "More", () => {
    more.hidden = !more.hidden;
    moreButton.setAttribute("aria-expanded", String(!more.hidden));
  });
  moreButton.setAttribute("aria-controls", more.id);
  moreButton.setAttribute("aria-expanded", "false");
  for (const [label, button] of [
    ["Up", Button.UP], ["Down", Button.DOWN], ["Previous", Button.LEFT], ["Next", Button.RIGHT],
    ["Filters / Stats", Button.STATS], ["Shiny / Next tab", Button.CYCLE_SHINY],
    ["Form / Previous tab", Button.CYCLE_FORM], ["Gender", Button.CYCLE_GENDER],
    ["Ability", Button.CYCLE_ABILITY], ["Nature", Button.CYCLE_NATURE],
    ["Tera / Info", Button.CYCLE_TERA], ["Speed +", Button.SPEED_UP], ["Speed -", Button.SLOW_DOWN],
  ] as const) add(more, label, () => send(button));
  const mode = add(more, "", () => {
    direct = !direct;
    try { localStorage.setItem("offline-direct-touch", direct ? "on" : "off"); } catch { /* session only */ }
    updateMode();
  });
  document.body.append(bar, more);
  const updateMode = () => {
    document.documentElement.dataset.directTouch = String(direct);
    mode.textContent = direct ? "Use classic controls" : "Use direct touch";
    resize();
  };
  const resize = () => {
    const app = document.getElementById("app");
    if (!app) return;
    // The native layout viewport is stable while the software keyboard opens.
    const safe = getComputedStyle(document.body);
    const left = parseFloat(safe.paddingLeft) || 0;
    const right = parseFloat(safe.paddingRight) || 0;
    const top = parseFloat(safe.paddingTop) || 0;
    const bottom = parseFloat(safe.paddingBottom) || 0;
    const width = document.documentElement.clientWidth - left - right;
    const height = document.documentElement.clientHeight - top - bottom;
    const box = fitGame(width, height, direct ? bar.offsetHeight : Math.min(height * 0.32, 220));
    Object.assign(app.style, {
      position: "absolute", width: `${box.width}px`, height: `${box.height}px`,
      left: `${box.left + left}px`, top: `${box.top + top}px`, transform: "none",
    });
    game.scale.refresh();
  };
  window.addEventListener("resize", resize);
  const observer = new ResizeObserver(resize);
  observer.observe(bar);
  updateMode();

  const gamePoint = (clientX: number, clientY: number) => {
    const rect = game.canvas.getBoundingClientRect();
    return { x: (clientX - rect.left) * game.canvas.width / rect.width,
      y: (clientY - rect.top) * game.canvas.height / rect.height };
  };
  let downX = 0, downY = 0;
  let pointerId: number | null = null;
  let dragged = false, lastRows = 0;
  let start = { x: 0, y: 0 };
  let downUi: typeof globalScene.ui;
  let downHandler: ReturnType<typeof globalScene.ui.getHandler>;
  const sameScreen = () => direct && globalScene?.ui === downUi && downUi?.getHandler() === downHandler;
  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerId !== pointerId || !sameScreen()) return;
    const dx = event.clientX - downX, dy = event.clientY - downY;
    if (Math.hypot(dx, dy) > 10) dragged = true;
    if (!dragged || Math.abs(dy) <= Math.abs(dx)) return;
    const current = gamePoint(event.clientX, event.clientY);
    const a = localPoint(downUi, start.x, start.y), b = localPoint(downUi, current.x, current.y);
    const rows = Math.trunc((a.y - b.y) / downHandler.getPointerScrollStep(start.x, start.y));
    if (rows !== lastRows) {
      downUi.processPointerScroll(start.x, start.y, rows - lastRows);
      lastRows = rows;
    }
  };
  const onPointerUp = (event: PointerEvent) => {
    if (event.pointerId !== pointerId) return;
    onPointerMove(event);
    pointerId = null;
    if (!sameScreen()) return;
    if (dragged) {
      const dx = event.clientX - downX, dy = event.clientY - downY;
      if (Math.abs(dx) > 32 && Math.abs(dx) > Math.abs(dy)) send(dx < 0 ? Button.RIGHT : Button.LEFT);
      return;
    }
    const point = gamePoint(event.clientX, event.clientY);
    if (point.x < 0 || point.x > game.canvas.width || point.y < 0 || point.y > game.canvas.height) return;
    globalScene.inputMethod = "touch";
    downUi.processPointer(point.x, point.y);
  };
  const onPointerCancel = () => { pointerId = null; };
  const onPointerDown = (event: PointerEvent) => {
    if (!event.isPrimary) { onPointerCancel(); return; }
    if (!direct || event.button !== 0 || !globalScene?.ui) return;
    pointerId = event.pointerId;
    dragged = false; lastRows = 0;
    downX = event.clientX; downY = event.clientY;
    start = gamePoint(downX, downY);
    downUi = globalScene.ui;
    downHandler = downUi.getHandler();
    game.canvas.setPointerCapture(event.pointerId);
  };
  let wheelRemainder = 0, wheelHandler: typeof downHandler;
  const onWheel = (event: WheelEvent) => {
    const ui = globalScene?.ui;
    if (!direct || !ui) return;
    const handler = ui.getHandler(), point = gamePoint(event.clientX, event.clientY);
    if (handler !== wheelHandler) { wheelRemainder = 0; wheelHandler = handler; }
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? game.canvas.clientHeight : 1);
    const a = gamePoint(0, 0), b = gamePoint(0, delta);
    wheelRemainder += localPoint(ui, b.x, b.y).y - localPoint(ui, a.x, a.y).y;
    const step = handler.getPointerScrollStep(point.x, point.y);
    const rows = Math.trunc(wheelRemainder / step);
    if (rows) { ui.processPointerScroll(point.x, point.y, rows); wheelRemainder -= rows * step; }
    event.preventDefault();
  };
  game.canvas.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerCancel);
  game.canvas.addEventListener("wheel", onWheel, { passive: false });
  game.events.once("destroy", () => {
    window.removeEventListener("resize", resize);
    observer.disconnect();
    game.canvas.removeEventListener("pointerdown", onPointerDown);
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    window.removeEventListener("pointercancel", onPointerCancel);
    game.canvas.removeEventListener("wheel", onWheel);
    bar.remove(); more.remove();
  });
}
