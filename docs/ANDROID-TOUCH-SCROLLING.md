# Android touch test build 2: scrolling

Build: **1.12.2.2-touch.2**, Android versionCode **2**, application ID **xyz.scooom.pkrtouch**. The signing certificate is unchanged from test build 1, so Android can install this as an update with the test app's local saves retained. The stable offline app still has separate saves.

## What changed

The first touch build converted a vertical swipe into one directional-button press on release. That moved the highlight instead of the viewport; the existing keyboard handlers only scrolled after the highlight reached an edge. Large grids needed many swipes before anything visibly scrolled.

Vertical dragging now moves the viewport in proportion to finger movement, while the finger is down. Lists clamp at the top and bottom. Mouse wheels use the same scrolling API. Touch cancellation, a drag that returns to its starting point, and dragging beyond the canvas do not become taps. The current screen's transition and tutorial guards still apply.

| Screen | Scrolling / selection behavior |
| --- | --- |
| General, display, audio and offline settings | Drag the options pane; visible rows and their values stay aligned. Scrolling never changes settings. |
| Keyboard and gamepad settings | The binding list has a direct scroll path too. |
| Long menus and held-item inventory | Drag the menu; tap a visible entry to use its existing action. Scroll arrows only scroll. Discard confirmation is retained. |
| Starter collection | Drag the grid; tap a visible Pokémon to open its menu, then Add to Party. Tap a team-column icon to manage that selected starter. |
| Pokédex collection | Drag the grid; tap the actual visible species to open its entry. Form-tray icons also accept direct selection. |
| Filter dropdowns | Drag the open dropdown without changing which filters are selected. |
| Egg list and hatch summary | Drag the grid; grid-helper and visible selection cursors are kept synchronized. |
| Save slots, run history, challenges, achievements, statistics and update notes | Each has a bounded scroll path appropriate to its row/grid or text layout. |

This pinned game version has no separate Pokémon PC-storage UI. The relevant collection and management screens are starter selection, the Pokédex and party/item management; no fictional PC screen was added.

## Checks

`scripts/test-touch-scrolling.cjs` drives real Chromium touch events through the running, built Phaser game. It uses an isolated browser context and test-only seeded collections/inventory; the test instrumentation and fixtures are not shipped in the APK. Assertions cover:

- Settings move immediately during a drag, mouse wheels work, values remain unchanged, and dragging back to the top clamps.
- Long menus select the correct absolute item after scrolling. Returning a drag to its start, cancellation, and a short non-scrollable list cannot activate an item.
- A starter collection larger than the viewport scrolls, returns to its top, selects Bulbasaur, adds it to the party, and opens its menu through the team icon.
- A real party held-item menu with eighteen held-item types scrolls. Scroll-arrow taps cannot discard. A visible item tap still requires confirmation and resolves to the correct held item.
- The Pokédex scrolls, opens the tapped species after its normal transition, and scrolls a long biome dropdown without changing filters.

The six existing layout/patch tests pass, including applying both touch patches twice to pristine upstream source plus wrapper-owned files with byte-identical results. TypeScript and the app web build pass. Android build 2 compiles, and its signature matches test build 1.

Physical Pixel Fold fold/unfold behavior still requires device acceptance. The additional bounded-scroll handlers outside the listed browser scenarios have source/type/build coverage; they have not all been exercised with populated real saves or in Android's WebView. Cloud-account integrations remain outside this test build's acceptance scope.

## Reproduce

Apply `scripts/apply-patches.sh android` as described in [the build guide](ANDROID-TOUCH.md). This runs `direct-touch.js`, followed by `direct-touch-scrolling.js`. Start the built game preview at `127.0.0.1:4173`, then run:

```text
node --test scripts/test-touch-layout.mjs scripts/test-touch-patches.cjs
node scripts/test-touch-scrolling.cjs
```

## Delivery self-check

| Criterion | Score | Evidence / remaining improvement |
| --- | --- | --- |
| Accuracy | 4/5 | Real touch-event assertions and matching APK signature; physical WebView checks remain. |
| Completeness | 4/5 | Settings, inventory, starters, Pokédex and other scroll owners covered; populated-save scenarios remain. |
| Clarity | 4/5 | Root cause, controls, PC-screen scope and checks documented; inherited wrapper build setup remains multi-step. |
| Actionability | 4/5 | Update APK, public source and checksums provided; device acceptance remains with the owner. |
| Conciseness | 4/5 | Detailed evidence is kept here; the handoff stays short. |

Overall: **4.0/5** for an Android test-build handoff. Next: exercise the update with the owner's real inventory and collection on the Pixel Fold, then expand populated-save coverage if a new failure appears.
