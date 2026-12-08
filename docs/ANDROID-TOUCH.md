# Android direct touch test build

This build adds tap targets to PokéRogue's existing menus instead of simulating a gamepad or moving a cursor through keyboard events. Tap New Game, menu rows, starters, party Pokémon, battle commands, moves, targets, rewards and settings values. Back, Menu, Confirm and Start remain available outside the game. More contains secondary actions and the saved classic-controls switch. Drag vertically to scroll lists and grids directly; mouse wheels work too. Dragging updates the viewport without moving a keyboard cursor first, clamps at list boundaries, and never activates an item. Horizontal swipes change pages.

The viewport preserves 16:9, centers the complete game, reserves the action bar's height, and recalculates on resize. It deliberately keeps letterboxing on square and tall screens: filling those screens would require cropping, stretching, or redesigning every game scene.

## Project map and ownership

- `scripts/apply-patches.sh`: ordered source patches. `new-files/` supplies additional game modules. Changes made only in the ignored `pokerogue-src/` build checkout would otherwise disappear on the next build.
- `patches/all/node/direct-touch.js`: adds pointer entry points to owning UI handlers and installs the viewport/control module. UI's existing transition and tutorial guards are retained.
- `new-files/src/system/offline/direct-touch.ts`: one game-lifetime DOM toolbar, pointer release handling, parent-transform-aware hit testing, resize observation and cleanup. It resolves the current handler on every tap and rejects drags/multitouch/stale-screen taps.
- `new-files/src/system/offline/touch-layout.ts`: pure aspect-preserving viewport calculation.
- Upstream `src/ui/ui.ts` dispatches to the current screen. `src/ui/handlers/` and `src/ui/settings/` own selection, validation, state changes and persistence; direct taps reuse those actions. `src/ui-inputs.ts` owns Back/Menu and secondary actions. Keyboard and physical controller handling remain available.
- `index.css` owns page layout and the classic overlay; only classic mode retains the old top alignment. The old post-build `canvas-scale-fix.js` is no longer invoked, avoiding a second scale applied after Phaser FIT.
- `configs/android/java/`: Capacitor Activity, immersive bars, renderer recovery, native save/update integration. Android already declares screen-size and layout configuration changes; JS handles the resulting resize.
- `.github/workflows/build-android.yml` and `configs/capacitor-versions.env`: upstream packaging procedure and native dependency versions.

## Source version

The repository's recorded pristine revision (`d7a5ecddf`) follows the Phaser 4 migration. Existing wrapper patches require removed Phaser 3 pipeline files, so that revision cannot run the current patch pipeline. This test uses the immediately preceding revision **215a58aaf** (game version **1.12.2.2**, Phaser **3.90.0**). This is an explicit test-build pin, not a migration of the wrapper to Phaser 4. The repository's main CI workflow still follows its configured upstream branch.

On Windows, clone with `git -c core.autocrlf=false clone ...` so the existing patches' LF string anchors match. The new direct-touch patch itself preserves the target files' line endings and is idempotent. The screenshot patch now accepts both older and newer touch-control imports.

## Rebuild

Requirements: Node 24, pnpm 10.34.5, Git Bash, Java 21 and Android SDK platform/build-tools 36. This session installed portable Java and Android tools inside ignored `pokerogue-src/.tools/`.

1. Clone `https://github.com/pagefaultgames/pokerogue.git` into `pokerogue-src` with LF checkout, fetch and check out `215a58aaf`, then initialize its pinned `assets` and `locales` submodules.
2. From this wrapper repository root, run `bash scripts/apply-patches.sh android`.
3. In `pokerogue-src`, run `pnpm install`. Add the Capacitor/plugin versions listed in `configs/capacitor-versions.env`, plus `file:../configs/capacitor-plugins/ota-unzip`.
4. Copy `configs/android/capacitor/capacitor.config-dev.json` into the game as `capacitor.config.json`. Run `pnpm build --mode app` in the game, then `bash scripts/apply-post-build-patches.sh android` from the wrapper root.
5. In the game, run `pnpm exec cap add android`. From the wrapper root run `node scripts/prepare-touch-apk.cjs`, then run `pnpm exec cap sync android` in the game.
6. Set `JAVA_HOME`, `ANDROID_HOME` and optionally `GRADLE_USER_HOME`, then run `android/gradlew.bat -p android :app:assembleDebug` from the game. The APK is `android/app/build/outputs/apk/debug/app-debug.apk`.

`prepare-touch-apk.cjs` uses application ID **xyz.scooom.pkrtouch**, version **1.12.2.2-touch.2**, and label **PokeRogue Touch Test**. It applies the existing native wrapper and icons, removes duplicate FileProviders, and omits OAuth callback registrations for this separate test app. Cloud-account sign-in is outside this test build's acceptance scope. Its local saves are separate from the installed stable app; export/import a save if needed. It is locally debug-signed, with no production signing material included in the source archive.

## Checks

Run from the wrapper root:

```text
node --test scripts/test-touch-layout.mjs scripts/test-touch-patches.cjs
```

Run `node scripts/test-touch-scrolling.cjs` against the preview server below for settings, long item menus, held-item inventory, starter grids and the Pok?dex. Test data is seeded only in the isolated browser context. Run `pnpm exec tsc --pretty false` and `pnpm build --mode app` in the game. The browser probe uses Playwright from the game's node_modules (`pnpm add -D @playwright/test`, `pnpm exec playwright install chromium`) and a `pnpm exec vite preview --host 127.0.0.1 --port 4173` server. Run `node scripts/probe-touch.cjs` from the wrapper root. It instruments served JS in the test browser to access the running game; that instrumentation is not in the APK.

The source ZIP includes this wrapper and the exact patched game source, with source/submodule revision metadata. Dependencies, SDKs, keystores, generated APK contents and binary asset submodules are excluded; the pinned public asset and locale repositories can be fetched for a rebuild.

When rebuilding the source ZIP itself, keep its included patched `pokerogue-src/` and skip steps 1–2. Run `git init` in that game directory (the dependency postinstall uses Git), clone `https://github.com/pagefaultgames/pokerogue-assets.git` as `assets` and `https://github.com/pagefaultgames/pokerogue-locales.git` as `locales`, and check each out at the SHA in `SOURCE-REVISIONS.json`. Continue with step 3. Rebuilding from a fresh wrapper checkout instead uses all six steps above.

## Pixel Fold acceptance

Install alongside the stable app. Tap New Game, choose a starter, start a run, tap Fight and a specific move. Check party switching, catching, rewards, settings tabs and a restart after switching to classic controls and back. Fold/unfold and rotate during a menu and during battle; the full game should remain visible, keep its proportions, retain the current run and keep taps aligned. Browser viewport resizing cannot prove Android's physical fold/inset lifecycle, so that last check needs the device.
