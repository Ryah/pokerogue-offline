const fs = require('node:fs');
const path = require('node:path');
const target = path.resolve(__dirname, '../README.md');
const original = fs.readFileSync(target, 'utf8');
const eol = original.includes('\r\n') ? '\r\n' : '\n';
const marker = '## Android direct-touch test build';
const section = `## Android direct-touch test build

This fork adds direct selection of menus, starter and party Pokémon, battle commands and moves. Tap the item you want instead of navigating with a virtual D-pad. A compact Back/Menu/Confirm/Start bar stays outside the game; **More** offers secondary actions and a saved switch to classic controls.

Drag vertically to scroll lists and collection grids; mouse wheels also scroll. Movement updates the list while your finger moves, and a drag never activates a menu item. Build 2 updates the original touch-test app in place and keeps its local saves.

The responsive layout keeps the complete game at its original 16:9 proportions, centers it, and adapts to screen resizing. Foldable and portrait screens retain letterboxing so the game is not cropped or stretched.

- [Download the test APK](https://github.com/Ryah/pokerogue-offline/releases/tag/android-touch-v1.12.2.2-test.2) — install **PokeRogue Touch Test** alongside your existing app. It uses a separate application ID and separate saves.
- The same release includes the exact patched game source ZIP and a SHA-256 checksum file.
- [Project map and rebuild instructions](docs/ANDROID-TOUCH.md)
- [Verification results and remaining device checks](docs/ANDROID-TOUCH-SCROLLING.md)

The test uses game **1.12.2.2**, pinned to upstream commit **215a58aaf1e88c94dda8b50457ac16bd2fffcc9b** with Phaser 3. The existing offline-wrapper patches do not yet support the later Phaser 4 migration. This is a prerelease for Android testing, not a replacement for the upstream stable release.

Verified: the touch-only new-game-to-battle path, selecting the second move, five viewport sizes, control-preference persistence, TypeScript, the Android build and APK signing. Physical Pixel Fold folding/unfolding, native lifecycle behavior and secondary menus still need device testing. Cloud-account integration is outside this test build's acceptance scope.

---

`;
if (!original.includes(marker)) {
  const anchor = '## Features';
  if (!original.includes(anchor)) throw new Error('README Features heading missing');
  fs.writeFileSync(target, original.replace(anchor, section.replaceAll('\n',eol)+anchor), 'utf8');
}
console.log('README updated; original encoding and line endings preserved.');
