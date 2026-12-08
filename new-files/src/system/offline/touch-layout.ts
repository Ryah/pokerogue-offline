/** One aspect-preserving fit; the toolbar has its own space outside the game. */
export function fitGame(width: number, height: number, toolbarHeight: number) {
  const availableHeight = Math.max(1, height - toolbarHeight);
  const gameWidth = Math.min(width, availableHeight * 16 / 9);
  const gameHeight = gameWidth * 9 / 16;
  return {
    width: gameWidth,
    height: gameHeight,
    left: (width - gameWidth) / 2,
    top: (availableHeight - gameHeight) / 2,
  };
}
